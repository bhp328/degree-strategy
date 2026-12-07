import { stripControl } from '../src/lib/ctrl.ts'
import type { Env } from './env.ts'

/** Request body ceiling for /api/analyze and /api/revise. */
export const MAX_BODY_BYTES = 24 * 1024
export const DEFAULT_DAILY_CAP = 400
export const DEFAULT_RATE_PER_MIN = 10
/** Requests with no client IP share one bucket with this stricter limit. */
export const UNKNOWN_RATE_PER_MIN = 3
export const DEFAULT_USER_DAILY_UNITS = 32
export const UNKNOWN_DAILY_UNITS = 8

export class HttpError extends Error {
  readonly status: number
  readonly code: string
  /** Extra JSON fields for the error body (never request content). */
  readonly extra: Record<string, unknown>
  constructor(status: number, code: string, message: string, extra: Record<string, unknown> = {}) {
    super(message)
    this.status = status
    this.code = code
    this.extra = extra
  }
}

/** Reads the body with a hard byte cap (also rejects early on Content-Length). */
export async function readLimitedText(request: Request, max = MAX_BODY_BYTES): Promise<string> {
  const declared = Number(request.headers.get('content-length') ?? '0')
  if (Number.isFinite(declared) && declared > max) throw new HttpError(413, 'body_too_large', `Request body exceeds ${max} bytes.`)
  const body = request.body
  if (!body) return ''
  const reader = body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > max) {
      await reader.cancel().catch(() => undefined)
      throw new HttpError(413, 'body_too_large', `Request body exceeds ${max} bytes.`)
    }
    chunks.push(value)
  }
  const buf = new Uint8Array(total)
  let off = 0
  for (const c of chunks) {
    buf.set(c, off)
    off += c.byteLength
  }
  return new TextDecoder().decode(buf)
}


/** Strips control/bidi/zero-width characters from every string in a JSON value (keeps \n and \t). */
export function deepSanitize<T>(value: T): T {
  if (typeof value === 'string') return stripControl(value) as T
  if (Array.isArray(value)) return value.map(deepSanitize) as T
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value)) out[k] = deepSanitize(v)
    return out as T
  }
  return value
}

/* ---------- client identity ---------- */

export type Endpoint = 'analyze' | 'revise' | 'cases' | 'feedback'

/**
 * Key of the caller. Cloudflare always sets cf-connecting-ip in production. A request without it on a local
 * host is the developer ("local"); anywhere else it is "unknown" and shares one strict bucket.
 */
export function clientKey(request: Request): string {
  const ip = request.headers.get('cf-connecting-ip')?.trim()
  if (ip) return ip.slice(0, 64)
  return isLocalHost(new URL(request.url).hostname) ? 'local' : 'unknown'
}

/* ---------- per-IP rate limit (per minute, separate counter per endpoint) ---------- */

const memHits = new Map<string, { n: number; reset: number }>()

/** True when the call is allowed. Uses the Rate Limiting binding when present, else per-isolate memory. */
export async function rateLimitOk(env: Env, ip: string, endpoint: Endpoint = 'analyze', now = Date.now()): Promise<boolean> {
  const key = `${endpoint}:${ip}`
  const unknown = ip === 'unknown'
  if (env.RATE_LIMITER && !unknown) {
    try {
      return (await env.RATE_LIMITER.limit({ key })).success
    } catch {
      // fall through to memory
    }
  }
  const configuredLimit = Math.max(1, Math.floor(Number(env.RATE_LIMIT_PER_MIN)) || DEFAULT_RATE_PER_MIN)
  const limit = unknown ? Math.min(configuredLimit, UNKNOWN_RATE_PER_MIN) : configuredLimit
  const cur = memHits.get(key)
  if (!cur || cur.reset <= now) {
    if (memHits.size > 5000) memHits.clear()
    memHits.set(key, { n: 1, reset: now + 60_000 })
    return true
  }
  cur.n++
  return cur.n <= limit
}

/* ---------- daily budgets: global calls + per-IP units ---------- */

const memDay = { day: '', global: 0, users: new Map<string, number>() }

export function utcDay(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10).replace(/-/g, '')
}

export function dailyLimit(env: Env): number {
  const n = Number(env.DAILY_CALL_CAP)
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : DEFAULT_DAILY_CAP
}

/** Per-IP daily AI budget in units. */
export function userDailyUnits(env: Env): number {
  const n = Number(env.USER_DAILY_UNITS)
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : DEFAULT_USER_DAILY_UNITS
}

/** Cost of one call in units: an analysis is 4, a revision is 2 (client-supplied mode cannot discount it). */
export function callUnits(endpoint: Endpoint, _mode?: 'user' | 'repair'): number {
  return endpoint === 'analyze' ? 4 : 2
}

/** Daily bucket key. The IP is hashed with the day, so nothing stored identifies a person or links days. */
async function bucketKey(ip: string, day: string): Promise<string> {
  if (ip === 'unknown' || ip === 'local') return ip
  const bytes = new TextEncoder().encode(`${day}:${ip}`)
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return Array.from(digest.slice(0, 10), (b) => b.toString(16).padStart(2, '0')).join('')
}

export type BudgetResult = { ok: true } | { ok: false; status: number; code: 'daily_cap' | 'daily_user_limit' | 'cap_unavailable'; message: string }

const DENY: Record<'daily_cap' | 'daily_user_limit' | 'cap_unavailable', BudgetResult & { ok: false }> = {
  daily_cap: { ok: false, status: 429, code: 'daily_cap', message: 'The free daily AI budget is used up. Findings that do not need AI still work; try again tomorrow (UTC).' },
  daily_user_limit: { ok: false, status: 429, code: 'daily_user_limit', message: 'You have used your AI analyses for today. The basic plan and manual editing still work; try again tomorrow (UTC).' },
  cap_unavailable: { ok: false, status: 503, code: 'cap_unavailable', message: 'The usage limiter is unavailable, so AI is paused. The basic plan still works.' },
}

/**
 * Takes one call from today's global budget and `units` from this IP's budget, atomically (neither is spent when
 * either is exhausted). Durable Object when bound. Without it, or if it errors, production FAILS CLOSED
 * (cap_unavailable); a per-isolate memory counter is allowed only on local hosts for development.
 */
export async function takeBudget(env: Env, opts: { ip: string; units: number; local: boolean; now?: number }): Promise<BudgetResult> {
  const day = utcDay(opts.now)
  const global = dailyLimit(env)
  const perUser = opts.ip === 'unknown' ? Math.min(userDailyUnits(env), UNKNOWN_DAILY_UNITS) : userDailyUnits(env)
  const key = await bucketKey(opts.ip, day)
  if (env.DAILY_CAP) {
    try {
      const stub = env.DAILY_CAP.get(env.DAILY_CAP.idFromName('global'))
      const q = new URLSearchParams({ day, globalLimit: String(global), key, keyLimit: String(perUser), units: String(opts.units) })
      const res = await stub.fetch(`https://cap.internal/take?${q}`, { method: 'POST' })
      const j = (await res.json()) as { ok?: boolean; reason?: string }
      if (j.ok === true) return { ok: true }
      if (j.reason === 'user') return DENY.daily_user_limit
      if (j.reason === 'global') return DENY.daily_cap
    } catch {
      // handled below
    }
    if (!opts.local) return DENY.cap_unavailable
  } else if (!opts.local) {
    return DENY.cap_unavailable
  }
  if (memDay.day !== day) {
    memDay.day = day
    memDay.global = 0
    memDay.users.clear()
  }
  if (memDay.global >= global) return DENY.daily_cap
  const used = memDay.users.get(key) ?? 0
  if (used + opts.units > perUser) return DENY.daily_user_limit
  memDay.global++
  memDay.users.set(key, used + opts.units)
  return { ok: true }
}

/** Test helper. */
export function resetGuards(): void {
  memHits.clear()
  memDay.day = ''
  memDay.global = 0
  memDay.users.clear()
}

/* ---------- Turnstile ---------- */

export function isLocalHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]' || hostname.endsWith('.localhost')
}

/**
 * Verifies a Turnstile token. Skipped (true) on a local host, or when no secret is set and TURNSTILE_REQUIRED is not "1".
 * With TURNSTILE_REQUIRED=1 (the public beta) a missing secret fails closed instead of silently turning the check off.
 */
export async function verifyTurnstile(env: Env, token: string | undefined, ip: string, hostname: string, fetchFn: typeof fetch = fetch): Promise<boolean> {
  if (isLocalHost(hostname)) return true
  if (!env.TURNSTILE_SECRET) return env.TURNSTILE_REQUIRED?.trim() !== '1'
  if (!token) return false
  try {
    const form = new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token })
    if (ip && ip !== 'unknown') form.set('remoteip', ip)
    const res = await fetchFn('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form, signal: AbortSignal.timeout(8000) })
    const j = (await res.json()) as { success?: boolean; hostname?: string }
    if (!j || j.success !== true) return false
    if (typeof j.hostname === 'string' && j.hostname.trim() && j.hostname.trim().toLowerCase() !== hostname.toLowerCase()) return false
    return true
  } catch {
    return false
  }
}
