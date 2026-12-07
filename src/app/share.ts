import { useSyncExternalStore } from 'react'
import { buildAnalyzeRequest } from '../ai/context'
import type { CaseRequest, FeedbackCategory } from '../ai/storeSchema'
import { FEEDBACK_MAX_CHARS } from '../ai/storeSchema'
import { cleanForAi, scrubText } from '../lib/deidentify'
import type { AcademicProfile } from '../lib/types'
import { ApiError } from './api'
import type { Lang } from './apiTypes'
import { toCompact } from './model'
import type { Strategy } from './model'
import { getTurnstileToken } from './turnstile'
import { APP_VERSION } from './version'

/**
 * Opt-in storage on the server (POST/DELETE /api/cases, POST /api/feedback).
 * A random deletion token is made here and kept only in this browser's localStorage; the server keeps its hash.
 * The token is kept even when "Delete my data" clears the rest, so server records can still be deleted.
 */
const KEY = 'degree-strategy:share:v1'

interface Record_ {
  v: 1
  token: string
  cases: number
  feedback: number
}

const listeners = new Set<() => void>()
const emit = (): void => {
  for (const l of listeners) l()
}

function read(): Record_ | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const r = JSON.parse(raw) as Partial<Record_>
    return r.v === 1 && typeof r.token === 'string' && /^[a-f0-9]{64}$/.test(r.token) ? { v: 1, token: r.token, cases: Number(r.cases) || 0, feedback: Number(r.feedback) || 0 } : null
  } catch {
    return null
  }
}

function write(r: Record_ | null): void {
  try {
    if (r) localStorage.setItem(KEY, JSON.stringify(r))
    else localStorage.removeItem(KEY)
  } catch {
    /* storage blocked: the token lives for this page view only */
  }
  emit()
}

export function newToken(): string {
  const b = new Uint8Array(32)
  crypto.getRandomValues(b)
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
}

/** The deletion token, created and stored before the first send so a lost response never orphans a record. */
export function ensureToken(): string {
  const r = read()
  if (r) return r.token
  const token = newToken()
  write({ v: 1, token, cases: 0, feedback: 0 })
  return token
}

function bump(kind: 'cases' | 'feedback'): void {
  const r = read()
  if (r) write({ ...r, [kind]: r[kind] + 1 })
}

/** Number of records this browser sent (0/0 when none). */
export function sentCounts(): { cases: number; feedback: number } {
  const r = read()
  return { cases: r?.cases ?? 0, feedback: r?.feedback ?? 0 }
}

const subscribe = (cb: () => void): (() => void) => {
  listeners.add(cb)
  return () => listeners.delete(cb)
}
const snapshot = (): string => {
  const c = sentCounts()
  return `${c.cases}:${c.feedback}`
}
export function useSentCounts(): { cases: number; feedback: number; any: boolean } {
  const [cases, feedback] = useSyncExternalStore(subscribe, snapshot, () => '0:0').split(':').map(Number)
  return { cases: cases ?? 0, feedback: feedback ?? 0, any: (cases ?? 0) + (feedback ?? 0) > 0 }
}

/* ---------- payloads ---------- */

/**
 * The case body: the same minimized context the AI receives (buildAnalyzeRequest scrubs the goal and every
 * free-text field with the profile's identity bag), the plans in compact form, and the rating.
 */
export function buildCasePayload(
  profile: AcademicProfile,
  goal: string,
  strategies: Strategy[],
  gradOf: (s: Strategy) => string | null,
  opts: { lang: Lang; rating?: number; militaryTerms?: number },
): Omit<CaseRequest, 'token' | 'turnstileToken'> {
  const a = buildAnalyzeRequest(profile, goal.trim() || (opts.lang === 'ko' ? '학업 계획' : 'Academic plan'), { lang: opts.lang, militaryTerms: opts.militaryTerms })
  return {
    optIn: true,
    appVersion: APP_VERSION,
    lang: opts.lang,
    goal: a.goal,
    context: a.context,
    strategies: strategies.slice(0, 4).map((s) => {
      const c = toCompact(s, gradOf(s))
      return { ...c, name: cleanForAi(c.name, profile.pii, 100), thesis: cleanForAi(c.thesis, profile.pii, 300) }
    }),
    ...(opts.rating ? { rating: opts.rating } : {}),
  }
}

/** Feedback text as it leaves the browser: identifiers scrubbed, whitespace trimmed, capped. */
export function cleanFeedbackText(text: string, profile: AcademicProfile | null): string {
  return scrubText(text, profile?.pii).replace(/\s+\n/g, '\n').trim().slice(0, FEEDBACK_MAX_CHARS)
}

/* ---------- transport ---------- */

async function send(method: 'POST' | 'DELETE', path: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const turnstileToken = await getTurnstileToken()
  let res: Response
  try {
    res = await fetch(path, {
      method,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(turnstileToken ? { ...body, turnstileToken } : body),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(20_000),
    })
  } catch {
    throw new ApiError('network', 'network')
  }
  const j = ((await res.json().catch(() => null)) ?? {}) as Record<string, unknown>
  if (!res.ok || j.ok !== true) {
    const code = typeof j.error === 'string' ? j.error : `HTTP ${res.status}`
    const e = new ApiError(res.status === 429 ? 'quota' : res.status === 400 || res.status === 413 ? 'input' : 'unavailable', code, res.status)
    e.code = code
    throw e
  }
  return j
}

/** Stores an opted-in case. Returns the server id (used to link the feedback that goes with it). */
export async function sendCase(payload: Omit<CaseRequest, 'token' | 'turnstileToken'>): Promise<string> {
  const token = ensureToken()
  const j = await send('POST', '/api/cases', { ...payload, token })
  bump('cases')
  lastCase = String(j.id)
  return lastCase
}

/** Id of the case saved after the latest AI advice on this page (feedback links to it). */
let lastCase: string | undefined
export const lastCaseId = (): string | undefined => lastCase

export interface FeedbackInput {
  rating?: number
  category?: FeedbackCategory
  text: string
  major?: string
  step?: 'landing' | 'profile' | 'goal' | 'workspace'
  caseId?: string
}

export async function sendFeedback(f: FeedbackInput): Promise<void> {
  const token = ensureToken()
  const body: Record<string, unknown> = { token, appVersion: APP_VERSION, text: f.text }
  if (f.rating) body.rating = f.rating
  if (f.category) body.category = f.category
  if (f.major && /^[a-z0-9-]{1,24}$/.test(f.major)) body.major = f.major
  if (f.step) body.step = f.step
  if (f.caseId) body.caseId = f.caseId
  await send('POST', '/api/feedback', body)
  bump('feedback')
}

/** Deletes every case and feedback row stored with this browser's token, then forgets the token. */
export async function deleteStored(): Promise<{ cases: number; feedback: number }> {
  const r = read()
  if (!r) return { cases: 0, feedback: 0 }
  const j = await send('DELETE', '/api/cases', { token: r.token })
  write(null)
  const d = (j.deleted ?? {}) as { cases?: number; feedback?: number }
  return { cases: d.cases ?? 0, feedback: d.feedback ?? 0 }
}
