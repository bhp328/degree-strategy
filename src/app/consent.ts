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
}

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
  needed = false
}
