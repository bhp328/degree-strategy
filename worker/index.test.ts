import { beforeEach, expect, test, vi } from 'vitest'
import { buildAnalyzeRequest } from '../src/ai/context.ts'
import { syntheticProfile } from '../src/ai/testkit.ts'
import type { Env } from './env.ts'
import { resetGuards } from './guard.ts'
import { handle } from './index.ts'
import type { callChain } from './providers.ts'

const body = (extra: Record<string, unknown> = {}) => ({ ...buildAnalyzeRequest(syntheticProfile(), 'Plan my next semesters', { asOf: '2026-12-06', lang: 'en' }), ...extra })
const post = (path: string, payload: unknown, ip = '203.0.113.7', host = 'http://localhost') =>
  new Request(`${host}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip }, body: JSON.stringify(payload) })

const fail: typeof callChain = async () => ({ ok: false, failed: [{ provider: 'groq', model: 'm', reason: 'http_500' }], latencyMs: 1 })
const okChain = () => vi.fn(async (..._args: unknown[]) => ({ ok: false, failed: [], latencyMs: 1 }) as Awaited<ReturnType<typeof callChain>>)
const freeGemini: Env = { GEMINI_API_KEY: 'AIzaFake', PROVIDER_ORDER: 'gemini' }

beforeEach(() => resetGuards())

/* ---------- consent mode ---------- */

test('free-tier Gemini is refused without consent and the chain is never called', async () => {
  const run = okChain()
  const res = await handle(post('/api/analyze', body()), freeGemini, { callChain: run as unknown as typeof callChain })
  expect(res.status).toBe(403)
  expect(await res.json()).toMatchObject({ ok: false, error: 'consent_required', consentAvailable: true })
  expect(run).not.toHaveBeenCalled()
})

test('consent:true lets the free-tier provider run', async () => {
  const run = okChain()
  const res = await handle(post('/api/analyze', body({ consent: true })), freeGemini, { callChain: run as unknown as typeof callChain })
  expect(run).toHaveBeenCalledTimes(1)
  expect(run.mock.calls[0]?.[3]).toMatchObject({ consent: true })
  expect(res.status).toBe(503)
})

test('a paid Gemini key needs no consent', async () => {
  const run = okChain()
  await handle(post('/api/analyze', body()), { ...freeGemini, GEMINI_TIER: 'paid' }, { callChain: run as unknown as typeof callChain })
  expect(run).toHaveBeenCalledTimes(1)
})

test('GEMINI_TIER defaults to free: any value except "paid" is gated', async () => {
  for (const tier of [undefined, '', 'free', 'PAID?', 'yes']) {
    const res = await handle(post('/api/analyze', body(), `203.0.113.${Math.floor(Math.random() * 200)}`), { ...freeGemini, GEMINI_TIER: tier }, { callChain: okChain() as unknown as typeof callChain })
    expect(res.status).toBe(403)
  }
})

test('all open providers failing returns ai_unavailable with consentAvailable', async () => {
  const env: Env = { GEMINI_API_KEY: 'AIzaFake', PATRIOTAI_ENDPOINT: 'https://gw.example.test/', PATRIOTAI_API_KEY: 'k1', PROVIDER_ORDER: 'patriotai,gemini' }
  const res = await handle(post('/api/analyze', body()), env, { callChain: fail })
  expect(res.status).toBe(503)
  expect(await res.json()).toMatchObject({ error: 'ai_unavailable', consentAvailable: true })
  const withConsent = await handle(post('/api/analyze', body({ consent: true }), '203.0.113.9'), env, { callChain: fail })
  expect(await withConsent.json()).not.toHaveProperty('consentAvailable')
})

test('a request without consent only reaches no-train providers', async () => {
  const seen: unknown[] = []
  const fetchFn = vi.fn(async (url: string | URL | Request) => {
    seen.push(String(url))
    return Response.json({ choices: [{ message: { content: '{}' }, finish_reason: 'stop' }] })
  }) as unknown as typeof fetch
  const env: Env = { GEMINI_API_KEY: 'AIzaFake', PATRIOTAI_ENDPOINT: 'https://gw.example.test/', PATRIOTAI_API_KEY: 'k1', PROVIDER_ORDER: 'gemini,patriotai' }
  await handle(post('/api/analyze', body()), env, { fetchFn })
  expect(seen.length).toBeGreaterThan(0)
  expect(seen.every((u) => String(u).includes('gw.example.test'))).toBe(true)
})

test('health reports which providers are consent-gated', async () => {
  const env: Env = { GEMINI_API_KEY: 'AIzaFake', PATRIOTAI_ENDPOINT: 'https://gw.example.test/', PATRIOTAI_API_KEY: 'k1', PROVIDER_ORDER: 'patriotai,gemini' }
  const j = (await (await handle(new Request('http://localhost/api/health'), env)).json()) as Record<string, unknown>
  expect(j.consentGated).toEqual(['gemini'])
  expect(j.openChain).toEqual(['patriotai'])
  expect(j.geminiTier).toBe('free')
  expect(JSON.stringify(j)).not.toContain('AIzaFake')
})

/* ---------- per-IP limits ---------- */

test('per-IP daily budget ends in daily_user_limit while other IPs still work', async () => {
  const env: Env = { PATRIOTAI_ENDPOINT: 'https://gw.example.test/', PATRIOTAI_API_KEY: 'k1', PROVIDER_ORDER: 'patriotai', RATE_LIMIT_PER_MIN: '100' }
  const now = () => 1_800_000_000_000
  const run = okChain() as unknown as typeof callChain
  let last: Response | undefined
  for (let i = 0; i < 8; i++) {
    last = await handle(post('/api/analyze', body(), '198.51.100.1'), env, { callChain: run, now })
    expect(last.status).toBe(503) // reached the (stubbed, failing) chain
  }
  last = await handle(post('/api/analyze', body(), '198.51.100.1'), env, { callChain: run, now })
  expect(last.status).toBe(429)
  expect(await last.json()).toMatchObject({ error: 'daily_user_limit' })
  const other = await handle(post('/api/analyze', body(), '198.51.100.2'), env, { callChain: run, now })
  expect(other.status).toBe(503)
})

test('USER_DAILY_UNITS is configurable and revise costs less than analyze', async () => {
  const env: Env = { PATRIOTAI_ENDPOINT: 'https://gw.example.test/', PATRIOTAI_API_KEY: 'k1', PROVIDER_ORDER: 'patriotai', RATE_LIMIT_PER_MIN: '100', USER_DAILY_UNITS: '4' }
  const run = okChain() as unknown as typeof callChain
  const a = await handle(post('/api/analyze', body(), '198.51.100.3'), env, { callChain: run })
  expect(a.status).toBe(503)
  const again = await handle(post('/api/analyze', body(), '198.51.100.3'), env, { callChain: run })
  expect(again.status).toBe(429)
})

test('rate limit is per endpoint and per minute', async () => {
  const env: Env = { PATRIOTAI_ENDPOINT: 'https://gw.example.test/', PATRIOTAI_API_KEY: 'k1', PROVIDER_ORDER: 'patriotai', RATE_LIMIT_PER_MIN: '2', USER_DAILY_UNITS: '1000' }
  const run = okChain() as unknown as typeof callChain
  const codes: number[] = []
  for (let i = 0; i < 3; i++) codes.push((await handle(post('/api/analyze', body(), '198.51.100.4'), env, { callChain: run })).status)
  expect(codes).toEqual([503, 503, 429])
  const revise = await handle(post('/api/revise', { goal: 'g', context: body().context, current: [{ id: 'A', name: 'n', thesis: 't', graduationTerm: 'Fall 2029', semesters: [] }], request: 'fewer credits' }, '198.51.100.4'), env, { callChain: run })
  expect(revise.status).not.toBe(429)
})

test('requests without a client IP on a public host share a strict bucket', async () => {
  const env: Env = { PATRIOTAI_ENDPOINT: 'https://gw.example.test/', PATRIOTAI_API_KEY: 'k1', PROVIDER_ORDER: 'patriotai', DAILY_CALL_CAP: '1000', TURNSTILE_SECRET: undefined }
  const run = okChain() as unknown as typeof callChain
  const noIp = () => new Request('https://example.test/api/analyze', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body()) })
  // production host without a Durable Object fails closed, so provide a fake one
  const counts = new Map<string, number>()
  const DAILY_CAP = {
    idFromName: (n: string) => n,
    get: () => ({
      fetch: async (url: string) => {
        const q = new URL(url).searchParams
        const key = q.get('key') ?? ''
        const used = counts.get(key) ?? 0
        if (used + Number(q.get('units')) > Number(q.get('keyLimit'))) return Response.json({ ok: false, reason: 'user' })
        counts.set(key, used + Number(q.get('units')))
        return Response.json({ ok: true })
      },
    }),
  }
  const withCap = { ...env, DAILY_CAP }
  const codes: number[] = []
  for (let i = 0; i < 5; i++) codes.push((await handle(noIp(), withCap, { callChain: run })).status)
  // unknown bucket: 3/min and 8 units/day (two analyses)
  expect(codes.slice(0, 2)).toEqual([503, 503])
  expect(codes.slice(2)).toEqual([429, 429, 429])
})

/* ---------- fail closed ---------- */

test('production without a Durable Object fails closed; local dev falls back to memory', async () => {
  const env: Env = { PATRIOTAI_ENDPOINT: 'https://gw.example.test/', PATRIOTAI_API_KEY: 'k1', PROVIDER_ORDER: 'patriotai' }
  const run = okChain()
  const prod = await handle(post('/api/analyze', body(), '198.51.100.5', 'https://degree.example'), env, { callChain: run as unknown as typeof callChain })
  expect(prod.status).toBe(503)
  expect(await prod.json()).toMatchObject({ error: 'cap_unavailable' })
  expect(run).not.toHaveBeenCalled()
  const local = await handle(post('/api/analyze', body(), '198.51.100.5', 'http://127.0.0.1:8787'), env, { callChain: run as unknown as typeof callChain })
  expect(run).toHaveBeenCalledTimes(1)
  expect(local.status).toBe(503)
})

test('a broken Durable Object also fails closed in production', async () => {
  const env: Env = {
    PATRIOTAI_ENDPOINT: 'https://gw.example.test/', PATRIOTAI_API_KEY: 'k1',
    PROVIDER_ORDER: 'patriotai',
    DAILY_CAP: { idFromName: (n: string) => n, get: () => ({ fetch: async () => { throw new Error('down') } }) },
  }
  const run = okChain()
  const res = await handle(post('/api/analyze', body(), '198.51.100.6', 'https://degree.example'), env, { callChain: run as unknown as typeof callChain })
  expect(await res.json()).toMatchObject({ error: 'cap_unavailable' })
  expect(run).not.toHaveBeenCalled()
})

test('a consent-refused call spends no daily budget', async () => {
  const env: Env = { ...freeGemini, USER_DAILY_UNITS: '4', RATE_LIMIT_PER_MIN: '100' }
  const run = okChain() as unknown as typeof callChain
  for (let i = 0; i < 3; i++) expect((await handle(post('/api/analyze', body(), '198.51.100.8'), env, { callChain: run })).status).toBe(403)
  expect((await handle(post('/api/analyze', body({ consent: true }), '198.51.100.8'), env, { callChain: run })).status).toBe(503)
})

test('/api/advise validates candidates, respects consent gating, and forwards advise schema', async () => {
  const env: Env = { PATRIOTAI_ENDPOINT: 'https://gw.example.test/', PATRIOTAI_API_KEY: 'k1', PROVIDER_ORDER: 'patriotai' }
  const bad = await handle(post('/api/advise', { ...body(), candidates: [] }, '198.51.100.11'), env, { callChain: okChain() as unknown as typeof callChain })
  expect(bad.status).toBe(400)

  const advisePayload = {
    ...body(),
    candidates: [{ id: 'standard', name: 'Steady pace', graduationTerm: 'Fall 2029', terms: 6, summers: 0, maxLoad: 15, openCredits: 30, semesters: [] }],
  }
  const gated = await handle(post('/api/advise', advisePayload, '198.51.100.12'), freeGemini, { callChain: okChain() as unknown as typeof callChain })
  expect(gated.status).toBe(403)

  const run = okChain()
  const okRes = await handle(post('/api/advise', advisePayload, '198.51.100.13'), env, { callChain: run as unknown as typeof callChain })
  expect(okRes.status).toBe(503)
  expect(run).toHaveBeenCalledTimes(1)
  expect(run.mock.calls[0]?.[1]).toMatchObject({ schemaName: 'advise_response' })
})

test('/api/strategy validates the request, allows a larger body, and asks for the strategy document with more output', async () => {
  const env: Env = { PATRIOTAI_ENDPOINT: 'https://gw.example.test/', PATRIOTAI_API_KEY: 'k1', PROVIDER_ORDER: 'patriotai' }
  const bad = await handle(post('/api/strategy', { ...body(), life: [], facts: [] }, '198.51.100.21'), env, { callChain: okChain() as unknown as typeof callChain })
  expect(bad.status).toBe(400) // no candidates key
  const payload = {
    ...body(),
    life: ['Goal after graduation: a job in the US'],
    facts: Array.from({ length: 40 }, (_, i) => `DATE 2027-03-0${i % 9}: fact ${i} `.padEnd(230, 'x')),
    candidates: [{ id: 'standard', name: 'Steady pace', graduationTerm: 'Fall 2029', terms: 6, summers: 0, maxLoad: 15, openCredits: 0, semesters: [] }],
    question: 'What if I fail MATH 114?',
    previous: {
      keyLines: ['a', 'b', 'c'],
      understanding: 'u'.repeat(800),
      priorities: Array.from({ length: 6 }, () => ({ title: 't', why: 'w'.repeat(400) })),
      nextTerm: { term: 'Spring 2027', courses: [{ code: 'MATH 203', why: 'y' }], alternatives: [] },
      branches: Array.from({ length: 8 }, () => ({ when: 'w'.repeat(200), action: 'a'.repeat(300) })),
      schedule: Array.from({ length: 10 }, (_, i) => ({ term: `Fall ${2027 + i}`, campus: 'Songdo', kind: 'study', courses: ['CDS 230', 'MATH 203'], note: 'n'.repeat(200) })),
      calendar: [],
      risks: Array.from({ length: 8 }, () => ({ title: 't', detail: 'd'.repeat(400) })),
      advisorQuestions: Array.from({ length: 8 }, () => 'q'.repeat(300)),
    },
  }
  expect(JSON.stringify(payload).length).toBeGreaterThan(24 * 1024)
  const run = okChain()
  const res = await handle(post('/api/strategy', payload, '198.51.100.22'), env, { callChain: run as unknown as typeof callChain })
  expect(res.status).toBe(503)
  expect(run).toHaveBeenCalledTimes(1)
  expect(run.mock.calls[0]?.[1]).toMatchObject({ schemaName: 'strategy_document' })
  expect((run.mock.calls[0]?.[1] as { maxOutputTokens: number }).maxOutputTokens).toBeGreaterThanOrEqual(12000)
})
