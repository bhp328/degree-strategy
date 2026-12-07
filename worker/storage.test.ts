import { beforeEach, expect, test, vi } from 'vitest'
import { buildAnalyzeRequest } from '../src/ai/context.ts'
import { syntheticProfile } from '../src/ai/testkit.ts'
import type { Env } from './env.ts'
import { deepSanitize, resetGuards } from './guard.ts'
import worker, { handle } from './index.ts'
import { MAX_CASE_BYTES, sha256Hex } from './storage.ts'
import { memoryD1 } from './testD1.ts'

const TOKEN = 'a'.repeat(64)
const OTHER = 'b'.repeat(64)
const req = (method: string, path: string, payload: unknown, ip = '203.0.113.20', host = 'http://localhost') =>
  new Request(`${host}${path}`, { method, headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip }, body: typeof payload === 'string' ? payload : JSON.stringify(payload) })

function caseBody(extra: Record<string, unknown> = {}) {
  const a = buildAnalyzeRequest(syntheticProfile(), 'Plan my next semesters. Contact me at someone@example.com, ID G01234567', { asOf: '2026-12-06', lang: 'en' })
  return {
    optIn: true,
    token: TOKEN,
    appVersion: 'test-1',
    lang: 'en',
    goal: a.goal,
    context: a.context,
    strategies: [{ id: 'a', name: 'Steady', thesis: 'Four regular terms', graduationTerm: 'Spring 2029', semesters: [{ term: 'Spring 2027', campus: 'Songdo', kind: 'study', courses: ['ECON 306', 'ECON 310'] }] }],
    rating: 4,
    ...extra,
  }
}

let env: Env & { DB: ReturnType<typeof memoryD1> }
beforeEach(() => {
  resetGuards()
  env = { DB: memoryD1() }
})
const rows = (table: string) => env.DB.raw.prepare(`SELECT * FROM ${table}`).all() as Record<string, unknown>[]

/* ---------- cases ---------- */

test('a case is stored only with optIn:true', async () => {
  for (const optIn of [undefined, false, 'true', 1]) {
    const res = await handle(req('POST', '/api/cases', caseBody({ optIn })), env)
    expect(res.status).toBe(403)
    expect(await res.json()).toMatchObject({ ok: false, error: 'opt_in_required' })
  }
  expect(rows('cases')).toHaveLength(0)
  const ok = await handle(req('POST', '/api/cases', caseBody()), env)
  expect(ok.status).toBe(200)
  const j = (await ok.json()) as { ok: boolean; id: string; expiresAt: number }
  expect(j.ok).toBe(true)
  const stored = rows('cases')
  expect(stored).toHaveLength(1)
  expect(stored[0]).toMatchObject({ id: j.id, rating: 4, app_version: 'test-1', token_hash: await sha256Hex(TOKEN) })
  expect(JSON.stringify(stored)).not.toContain(TOKEN)
})

test('identity fields are rejected and identifiers in text are scrubbed', async () => {
  for (const extra of [{ name: 'Test Student' }, { studentId: 'G01234567' }, { email: 'x@example.com' }, { pdf: 'JVBERi0xLjQK' }]) {
    const res = await handle(req('POST', '/api/cases', caseBody(extra)), env)
    expect(res.status).toBe(400)
  }
  expect(rows('cases')).toHaveLength(0)
  const body = caseBody()
  body.context = { ...body.context, notes: ['call 703-555-0100 or mail advisor@example.edu'] }
  // a stray identity bag nested in the context is dropped by the schema
  ;(body.context as Record<string, unknown>).pii = { names: ['Test Student'] }
  const res = await handle(req('POST', '/api/cases', body), env)
  expect(res.status).toBe(200)
  const dump = JSON.stringify(rows('cases'))
  expect(dump).not.toMatch(/G01234567|someone@example\.com|advisor@example\.edu|703-555-0100|Test Student/)
  expect(dump).toContain('[id]')
  expect(dump).toContain('[email]')
})

test('size limits: oversize case and feedback bodies are refused with 413', async () => {
  const big = caseBody({ goal: 'x'.repeat(MAX_CASE_BYTES) })
  expect((await handle(req('POST', '/api/cases', big), env)).status).toBe(413)
  expect((await handle(req('POST', '/api/feedback', { appVersion: 't', text: 'y'.repeat(8000) }), env)).status).toBe(413)
  // within the byte cap but over the 1000-character field limit
  expect((await handle(req('POST', '/api/feedback', { appVersion: 't', text: 'y'.repeat(1001) }), env)).status).toBe(400)
  expect(rows('feedback')).toHaveLength(0)
})

test('deletion by token removes only that token\'s cases and feedback', async () => {
  await handle(req('POST', '/api/cases', caseBody()), env)
  await handle(req('POST', '/api/cases', caseBody({ token: OTHER })), env)
  await handle(req('POST', '/api/feedback', { appVersion: 't', rating: 5, token: TOKEN }), env)
  await handle(req('POST', '/api/feedback', { appVersion: 't', rating: 2 }), env)
  const res = await handle(req('DELETE', '/api/cases', { token: TOKEN }), env)
  expect(await res.json()).toEqual({ ok: true, deleted: { cases: 1, feedback: 1 } })
  expect(rows('cases')).toHaveLength(1)
  expect(rows('cases')[0]?.token_hash).toBe(await sha256Hex(OTHER))
  expect(rows('feedback')).toHaveLength(1)
  // bad token shape
  expect((await handle(req('DELETE', '/api/cases', { token: 'short' }), env)).status).toBe(400)
})

test('expired rows are purged on write and by the cron handler', async () => {
  const t0 = Date.UTC(2026, 0, 1)
  await handle(req('POST', '/api/cases', caseBody()), { ...env, CASE_RETENTION_DAYS: '1' }, { now: () => t0 })
  expect(rows('cases')).toHaveLength(1)
  await handle(req('POST', '/api/feedback', { appVersion: 't', rating: 3 }), env, { now: () => t0 + 2 * 86_400_000 })
  expect(rows('cases')).toHaveLength(0)
  await handle(req('POST', '/api/cases', caseBody()), { ...env, CASE_RETENTION_DAYS: '1' }, { now: () => Date.now() - 3 * 86_400_000 })
  expect(rows('cases')).toHaveLength(1)
  await worker.scheduled(undefined, env)
  expect(rows('cases')).toHaveLength(0)
})

/* ---------- feedback ---------- */

test('feedback text is scrubbed and stores only coarse context', async () => {
  const res = await handle(req('POST', '/api/feedback', { appVersion: 't', rating: 2, category: 'bug', text: '학번 G01234567, 메일 me@example.com 으로 연락 주세요', major: 'econ-ba', step: 'workspace' }), env)
  expect(res.status).toBe(200)
  const [row] = rows('feedback')
  expect(row).toMatchObject({ rating: 2, category: 'bug', major: 'econ-ba', step: 'workspace', case_id: null, token_hash: null })
  expect(String(row?.text)).not.toMatch(/G01234567|me@example\.com/)
  expect(String(row?.text)).toContain('[id]')
})

test('feedback validation: needs rating or text, rejects profile fields and free-text context', async () => {
  expect((await handle(req('POST', '/api/feedback', { appVersion: 't', text: '  ' }), env)).status).toBe(400)
  expect((await handle(req('POST', '/api/feedback', { appVersion: 't', rating: 3, context: { completed: ['ECON 103'] } }), env)).status).toBe(400)
  expect((await handle(req('POST', '/api/feedback', { appVersion: 't', rating: 3, major: 'Economics, Test Student' }), env)).status).toBe(400)
  expect((await handle(req('POST', '/api/feedback', { appVersion: 't', rating: 9 }), env)).status).toBe(400)
  expect(rows('feedback')).toHaveLength(0)
})

test('feedback links to a case only when the same token opted in', async () => {
  const saved = (await (await handle(req('POST', '/api/cases', caseBody()), env)).json()) as { id: string }
  await handle(req('POST', '/api/feedback', { appVersion: 't', rating: 4, token: OTHER, caseId: saved.id }), env)
  await handle(req('POST', '/api/feedback', { appVersion: 't', rating: 4, token: TOKEN, caseId: saved.id }), env)
  expect(rows('feedback').map((r) => r.case_id)).toEqual([null, saved.id])
})

/* ---------- guard ---------- */

test('storage endpoints share the guard: method, rate limit, Turnstile, missing DB', async () => {
  expect((await handle(new Request('http://localhost/api/feedback', { method: 'GET' }), env)).status).toBe(405)
  expect((await handle(req('POST', '/api/feedback', 'not json'), env)).status).toBe(400)
  for (let i = 0; i < 10; i++) await handle(req('POST', '/api/feedback', { appVersion: 't', rating: 3 }, '198.51.100.4'), env)
  expect((await handle(req('POST', '/api/feedback', { appVersion: 't', rating: 3 }, '198.51.100.4'), env)).status).toBe(429)

  const fetchFn = vi.fn(async () => Response.json({ success: false })) as unknown as typeof fetch
  const prod = { ...env, TURNSTILE_SECRET: 'secret' }
  const denied = await handle(req('POST', '/api/cases', caseBody(), '198.51.100.5', 'https://degree.example.org'), prod, { fetchFn })
  expect(denied.status).toBe(403)
  expect(await denied.json()).toMatchObject({ error: 'turnstile_failed' })
  const okFetch = vi.fn(async () => Response.json({ success: true })) as unknown as typeof fetch
  expect((await handle(req('POST', '/api/cases', caseBody({ turnstileToken: 'tok' }), '198.51.100.6', 'https://degree.example.org'), prod, { fetchFn: okFetch })).status).toBe(200)

  const badHostFetch = vi.fn(async () => Response.json({ success: true, hostname: 'evil.example' })) as unknown as typeof fetch
  const hostDenied = await handle(req('POST', '/api/cases', caseBody({ turnstileToken: 'tok' }), '198.51.100.8', 'https://degree.example.org'), prod, { fetchFn: badHostFetch })
  expect(hostDenied.status).toBe(403)
  expect(await hostDenied.json()).toMatchObject({ error: 'turnstile_failed' })

  const matchHostFetch = vi.fn(async () => Response.json({ success: true, hostname: ' DEGREE.EXAMPLE.ORG ' })) as unknown as typeof fetch
  expect((await handle(req('POST', '/api/cases', caseBody({ turnstileToken: 'tok' }), '198.51.100.9', 'https://degree.example.org'), prod, { fetchFn: matchHostFetch })).status).toBe(200)

  const noDb = await handle(req('POST', '/api/feedback', { appVersion: 't', rating: 3 }, '198.51.100.7'), {})
  expect(noDb.status).toBe(503)
  expect(await noDb.json()).toMatchObject({ error: 'storage_unavailable' })
})

test('daily store cap stops new rows', async () => {
  const capped = { ...env, STORE_DAILY_CAP: '2' }
  for (let i = 0; i < 2; i++) expect((await handle(req('POST', '/api/feedback', { appVersion: 't', rating: 3 }, `192.0.2.${i}`), capped)).status).toBe(200)
  const res = await handle(req('POST', '/api/feedback', { appVersion: 't', rating: 3 }, '192.0.2.9'), capped)
  expect(res.status).toBe(429)
  expect(await res.json()).toMatchObject({ error: 'store_daily_cap' })
})

test('T27 regression: deepSanitize and storage routes strip control, bidi and zero-width characters', async () => {
  const dirty = {
    goal: 'Finish\u0000 in\u202e 2028\u200b\nNext\tline\ufeff',
    nested: [{ note: 'A\u0007B\u2060C' }],
  }
  expect(deepSanitize(dirty)).toEqual({
    goal: 'Finish  in  2028 \nNext\tline ',
    nested: [{ note: 'A B C' }],
  })

  const body = caseBody({ goal: 'Goal\u0000 with\u202e hidden\u200b chars' })
  expect((await handle(req('POST', '/api/cases', body), env)).status).toBe(200)
  expect((await handle(req('POST', '/api/feedback', { appVersion: 't', text: 'Bug\u0007\u202e\ufeff report' }), env)).status).toBe(200)
  const dump = JSON.stringify([...rows('cases'), ...rows('feedback')])
  expect(dump).not.toMatch(/[\u0000\u0007\u200b\u202e\ufeff]/)
})

test('T30 regression: no PII survives saveCase or saveFeedback D1 storage', async () => {
  const profile = syntheticProfile()
  profile.pii = {
    names: ['Minsu Kim'],
    gNumbers: ['G09876543'],
    emails: ['minsu.kim@example.edu'],
    advisors: ['Dana Advisor'],
  }
  profile.exceptions = ['Approved by Dana Advisor for Minsu Kim (G09876543), RRN 990101-1234567']
  const analyzed = buildAnalyzeRequest(
    profile,
    'Goal by Minsu Kim G09876543 RRN 990101-1234567 alt 0203043123456 tel 010-1234-5678 / 703-555-0199 mail minsu.kim@example.edu',
    { asOf: '2026-12-06', lang: 'en' },
  )
  const casePayload = {
    optIn: true,
    token: TOKEN,
    appVersion: 'test-1',
    lang: 'en',
    goal: analyzed.goal,
    context: {
      ...analyzed.context,
      notes: ['RRN 990101-1234567, unhyphenated 0203043123456, phone 010-1234-5678, G09876543, minsu.kim@example.edu'],
    },
    strategies: [
      {
        id: 'a',
        name: 'Plan G09876543',
        thesis: 'Contact minsu.kim@example.edu or 990101-1234567',
        graduationTerm: 'Spring 2029',
        semesters: [{ term: 'Spring 2027', campus: 'Songdo', kind: 'study', courses: ['ECON 306'] }],
      },
    ],
    rating: 5,
  }
  expect((await handle(req('POST', '/api/cases', casePayload), env)).status).toBe(200)
  expect(
    (
      await handle(
        req('POST', '/api/feedback', {
          appVersion: 't',
          text: 'Contact G09876543, 990101-1234567, 0203043123456, 010-1234-5678, 703-555-0199, minsu.kim@example.edu',
        }),
        env,
      )
    ).status,
  ).toBe(200)

  const dump = JSON.stringify([...rows('cases'), ...rows('feedback')])
  for (const secret of ['Minsu', 'Kim', 'Dana', 'Advisor', 'G09876543', 'minsu.kim@example.edu', '990101-1234567', '0203043123456', '010-1234-5678', '703-555-0199']) {
    expect(dump).not.toContain(secret)
  }
  expect(dump).toContain('[id]')
  expect(dump).toContain('[email]')
  expect(dump).toContain('[phone]')
})
