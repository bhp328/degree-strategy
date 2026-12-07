import { useSyncExternalStore } from 'react'

/**
 * "Free mode" consent. The server skips free-tier AI providers (whose terms allow product improvement and
 * human review of inputs) unless a request carries consent:true. The choice lives only in this browser's
 * localStorage, is revocable at any time, and is removed by clearConsent().
 */
const KEY = 'degree-strategy:consent:v1'

interface Stored {
  v: 1
  freeMode: true
  /** ISO date the box was ticked (day precision). */
  at: string
}

const listeners = new Set<() => void>()
let needed = false
let granted: boolean | null = null

function read(): boolean {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return false
    const s = JSON.parse(raw) as Partial<Stored>
    return s.v === 1 && s.freeMode === true
  } catch {
    return false
  }
}

function emit(): void {
  for (const l of listeners) l()
}

export function hasConsent(): boolean {
  if (granted === null) granted = read()
  return granted
}

export function setConsent(on: boolean): void {
  granted = on
  try {
    if (on) localStorage.setItem(KEY, JSON.stringify({ v: 1, freeMode: true, at: new Date().toISOString().slice(0, 10) } satisfies Stored))
    else localStorage.removeItem(KEY)
  } catch {
    /* storage blocked: consent then lasts for this page view only */
  }
  emit()
}

/** Withdraws consent and forgets the "needed" hint. Call from "delete my data". */
export function clearConsent(): void {
  needed = false
  setConsent(false)
  setSendConsent(false)
  setStoreConsent(false)
}

/**
 * Required consent to send the de-identified credit summary to the AI at all (owner decision 2026-12-07,
 * docs/DIRECTIVES.md #13). Without it nothing goes to any AI; the code-built plans still work.
 */
const SEND_KEY = 'degree-strategy:send-consent:v1'
let sendGranted: boolean | null = null

export function hasSendConsent(): boolean {
  if (sendGranted === null) {
    try {
      sendGranted = localStorage.getItem(SEND_KEY) !== null
    } catch {
      sendGranted = false
    }
  }
  return sendGranted
}

export function setSendConsent(on: boolean): void {
  sendGranted = on
  try {
    if (on) localStorage.setItem(SEND_KEY, new Date().toISOString().slice(0, 10))
    else localStorage.removeItem(SEND_KEY)
  } catch {
    /* storage blocked: lasts for this page view only */
  }
  emit()
}

export function useSendConsent(): [boolean, (on: boolean) => void] {
  const s = useSyncExternalStore(subscribe, () => (hasSendConsent() ? '1' : '0'), () => '0')
  return [s === '1', setSendConsent]
}

/**
 * Required consent to keep the de-identified academic data (structured transcript/audit data, answers, plans) on the
 * server to support more majors (owner decision 2026-12-07 "둘 다 필수로", docs/DIRECTIVES.md #13). Asked together with
 * the send consent before AI advice; plans without AI need neither.
 */
const STORE_KEY = 'degree-strategy:store-consent:v1'
let storeGranted: boolean | null = null

export function hasStoreConsent(): boolean {
  if (storeGranted === null) {
    try {
      storeGranted = localStorage.getItem(STORE_KEY) !== null
    } catch {
      storeGranted = false
    }
  }
  return storeGranted
}

export function setStoreConsent(on: boolean): void {
  storeGranted = on
  try {
    if (on) localStorage.setItem(STORE_KEY, new Date().toISOString().slice(0, 10))
    else localStorage.removeItem(STORE_KEY)
  } catch {
    /* storage blocked: lasts for this page view only */
  }
  emit()
}

export function useStoreConsent(): [boolean, (on: boolean) => void] {
  const s = useSyncExternalStore(subscribe, () => (hasStoreConsent() ? '1' : '0'), () => '0')
  return [s === '1', setStoreConsent]
}

/** Both required consents for AI advice. */
export const hasAiConsents = (): boolean => hasSendConsent() && hasStoreConsent()

/** True after the server said a free-mode provider could answer if the student agrees. */
export function consentNeeded(): boolean {
  return needed
}

export function markConsentNeeded(on = true): void {
  if (needed === on) return
  needed = on
  emit()
}

const subscribe = (cb: () => void): (() => void) => {
  listeners.add(cb)
  return () => listeners.delete(cb)
}
const snapshot = (): string => `${hasConsent() ? 1 : 0}${needed ? 1 : 0}`

export function useConsent(): { granted: boolean; needed: boolean; grant(): void; revoke(): void } {
  const s = useSyncExternalStore(subscribe, snapshot, () => '00')
  return { granted: s[0] === '1', needed: s[1] === '1', grant: () => setConsent(true), revoke: () => setConsent(false) }
}

/** Test helper: forget the cached value so the next read hits localStorage again. */
export function resetConsentCache(): void {
  granted = null
  sendGranted = null
  storeGranted = null
  needed = false
}
