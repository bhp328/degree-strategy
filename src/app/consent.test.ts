import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { analyze } from './api'
import { clearConsent, consentNeeded, hasConsent, hasSendConsent, hasStoreConsent, resetConsentCache, setConsent, setSendConsent, setStoreConsent } from './consent'
import type { AnalyzeRequest } from './apiTypes'

const store = new Map<string, string>()
beforeEach(() => {
  store.clear()
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) })
  resetConsentCache()
  setSendConsent(true)
  setStoreConsent(true)
})
afterEach(() => vi.unstubAllGlobals())

test('consent is stored locally, revocable, and clearConsent removes it', () => {
  expect(hasConsent()).toBe(false)
  setConsent(true)
  expect(JSON.parse(store.get('degree-strategy:consent:v1') ?? '{}')).toMatchObject({ v: 1, freeMode: true })
  resetConsentCache()
  expect(hasConsent()).toBe(true)
  clearConsent()
  expect(store.size).toBe(0)
  expect(hasConsent()).toBe(false)
})

test('requests carry consent only when granted, and no Turnstile token without a sitekey', async () => {
  const sent: Record<string, unknown>[] = []
  vi.stubGlobal('fetch', vi.fn(async (_u: string, init: RequestInit) => (sent.push(JSON.parse(String(init.body))), Response.json({ ok: true, data: {} }))))
  await analyze({ goal: 'g' } as unknown as AnalyzeRequest)
  setConsent(true)
  await analyze({ goal: 'g' } as unknown as AnalyzeRequest)
  expect(sent[0]).toEqual({ goal: 'g' })
  expect(sent[1]).toEqual({ goal: 'g', consent: true })
})

test('a consent_required answer flags the UI to offer free mode', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ ok: false, error: 'consent_required', message: 'x', consentAvailable: true }, { status: 403 })))
  await expect(analyze({} as AnalyzeRequest)).rejects.toMatchObject({ kind: 'unavailable', code: 'consent_required', consentAvailable: true })
  expect(consentNeeded()).toBe(true)
})

test('daily_user_limit is a quota error', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ ok: false, error: 'daily_user_limit', message: 'x' }, { status: 429 })))
  await expect(analyze({} as AnalyzeRequest)).rejects.toMatchObject({ kind: 'quota', code: 'daily_user_limit' })
})

test('without the consent to send, nothing leaves the browser; delete-my-data withdraws it', async () => {
  setSendConsent(false)
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  await expect(analyze({} as AnalyzeRequest)).rejects.toMatchObject({ kind: 'input', message: 'send_consent_required' })
  expect(fetch).not.toHaveBeenCalled()
  setSendConsent(true)
  expect(hasSendConsent()).toBe(true)
  clearConsent()
  resetConsentCache()
  expect(hasSendConsent()).toBe(false)
})

test('both required consents gate every AI request; either one missing blocks it', async () => {
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  setStoreConsent(false)
  await expect(analyze({} as AnalyzeRequest)).rejects.toMatchObject({ message: 'send_consent_required' })
  setStoreConsent(true)
  setSendConsent(false)
  await expect(analyze({} as AnalyzeRequest)).rejects.toMatchObject({ message: 'send_consent_required' })
  expect(fetch).not.toHaveBeenCalled()
  clearConsent()
  resetConsentCache()
  expect(hasStoreConsent()).toBe(false)
})
