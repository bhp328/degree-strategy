import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { isValidElement } from 'react'
import policyText from '../../docs/PRIVACY.md?raw'
import { CaseRequestSchema, FeedbackRequestSchema } from '../ai/storeSchema'
import { syntheticProfile } from '../ai/testkit'
import { renderPolicy } from './components/PrivacyPolicy'
import { baselinePlan } from './plan'
import { buildCasePayload, cleanFeedbackText, deleteStored, ensureToken, sendCase, sendFeedback, sentCounts } from './share'

const store = new Map<string, string>()
let calls: { url: string; method: string; body: Record<string, unknown> }[] = []
let reply: () => Response = () => Response.json({ ok: true, id: '00000000-0000-4000-8000-000000000000' })

beforeEach(() => {
  store.clear()
  calls = []
  reply = () => Response.json({ ok: true, id: '00000000-0000-4000-8000-000000000000' })
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) })
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, method: String(init.method), body: JSON.parse(String(init.body)) })
    return reply()
  }))
})
afterEach(() => vi.unstubAllGlobals())

const profile = syntheticProfile

test('the deletion token is random hex, stored before sending and stable', () => {
  const a = ensureToken()
  expect(a).toMatch(/^[a-f0-9]{64}$/)
  expect(ensureToken()).toBe(a)
  expect(JSON.parse(store.get('degree-strategy:share:v1') ?? '{}')).toMatchObject({ v: 1, token: a })
})

test('the case payload is the minimized context: valid, no identity, no raw text fields', () => {
  const p = profile()
  const plan = baselinePlan(p, {}, 'ko')
  const payload = buildCasePayload(p, '저는 Maria Santos, G12345678, maria@example.com 입니다. 다음 학기 계획', [{ ...plan, name: 'Maria Santos 계획' }], () => 'Spring 2029', { lang: 'ko', rating: 4 })
  const parsed = CaseRequestSchema.safeParse({ ...payload, token: ensureToken() })
  expect(parsed.success).toBe(true)
  const dump = JSON.stringify(payload)
  expect(dump).not.toMatch(/Maria|Santos|G12345678|maria@example\.com|Robert|Klein/)
  expect(Object.keys(payload).sort()).toEqual(['appVersion', 'context', 'goal', 'lang', 'optIn', 'rating', 'strategies'])
  expect(payload.optIn).toBe(true)
  expect(payload.strategies[0]?.graduationTerm).toBe('Spring 2029')
})

test('feedback text is scrubbed in the browser and capped', () => {
  const p = profile()
  const out = cleanFeedbackText('Maria Santos 입니다. G12345678 / test@example.com 확인 부탁', p)
  expect(out).not.toMatch(/Maria|Santos|G12345678|test@example\.com/)
  expect(cleanFeedbackText('x'.repeat(5000), null)).toHaveLength(1000)
})

test('sendFeedback sends only coarse context and passes the server schema', async () => {
  await sendFeedback({ rating: 5, category: 'advice', text: 'good', major: 'econ-ba', step: 'workspace' })
  await sendFeedback({ text: 'hi', major: 'Economics BA (Maria)' })
  expect(calls).toHaveLength(2)
  expect(calls[0]).toMatchObject({ url: '/api/feedback', method: 'POST' })
  expect(Object.keys(calls[0]!.body).sort()).toEqual(['appVersion', 'category', 'major', 'rating', 'step', 'text', 'token'])
  expect(calls[1]!.body).not.toHaveProperty('major')
  for (const c of calls) expect(FeedbackRequestSchema.safeParse(c.body).success).toBe(true)
  expect(sentCounts()).toEqual({ cases: 0, feedback: 2 })
})

test('sendCase uses the same token; deleteStored deletes by token and forgets it, keeps it on failure', async () => {
  const p = profile()
  const plan = baselinePlan(p, {}, 'en')
  const id = await sendCase(buildCasePayload(p, 'plan', [plan], () => null, { lang: 'en' }))
  expect(id).toMatch(/^[0-9a-f-]{36}$/)
  const token = calls[0]!.body.token
  expect(sentCounts().cases).toBe(1)

  reply = () => Response.json({ ok: false, error: 'rate_limited' }, { status: 429 })
  await expect(deleteStored()).rejects.toThrow()
  expect(store.has('degree-strategy:share:v1')).toBe(true)

  reply = () => Response.json({ ok: true, deleted: { cases: 1, feedback: 0 } })
  expect(await deleteStored()).toEqual({ cases: 1, feedback: 0 })
  expect(calls.at(-1)).toMatchObject({ url: '/api/cases', method: 'DELETE', body: { token } })
  expect(store.has('degree-strategy:share:v1')).toBe(false)
  expect(sentCounts()).toEqual({ cases: 0, feedback: 0 })
})

test('the privacy policy draft renders and covers the required topics', () => {
  const nodes = renderPolicy(policyText)
  expect(nodes.length).toBeGreaterThan(10)
  expect(nodes.every((n) => isValidElement(n))).toBe(true)
  for (const word of ['초안', '브라우저', '무료 모드', '동의', '365일', '내 저장 데이터 삭제', '국외 이전', '연락처']) expect(policyText).toContain(word)
})
