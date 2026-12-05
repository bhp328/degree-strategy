import { stripControl } from '../src/lib/ctrl.ts'
import type { Env } from './env.ts'

/** Request body ceiling for /api/analyze and /api/revise. */
export const MAX_BODY_BYTES = 24 * 1024
export const DEFAULT_DAILY_CAP = 400
export const DEFAULT_RATE_PER_MIN = 6

export class HttpError extends Error {
  readonly status: number
  readonly code: string
  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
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

/* ---------- per-IP rate limit ---------- */

const memHits = new Map<string, { n: number; reset: number }>()

/** True when the call is allowed. Uses the Rate Limiting binding when present, else per-isolate memory. */
export async function rateLimitOk(env: Env, ip: string, now = Date.now()): Promise<boolean> {
  if (env.RATE_LIMITER) {
    try {
      return (await env.RATE_LIMITER.limit({ key: ip })).success
    } catch {
      // fall through to memory
    }
  }
  const limit = Math.max(1, Number(env.RATE_LIMIT_PER_MIN) || DEFAULT_RATE_PER_MIN)
  const cur = memHits.get(ip)
  if (!cur || cur.reset <= now) {
    if (memHits.size > 5000) memHits.clear()
    memHits.set(ip, { n: 1, reset: now + 60_000 })
    return true
  }
  cur.n++
  return cur.n <= limit
}

/* ---------- global daily cap ---------- */

const memDay = { day: '', n: 0 }

export function utcDay(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10).replace(/-/g, '')
}

export function dailyLimit(env: Env): number {
  const n = Number(env.DAILY_CALL_CAP)
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : DEFAULT_DAILY_CAP
}

/**
 * Takes one unit of today's global budget. Durable Object when bound (strict, global);
 * otherwise a per-isolate counter (best effort only: resets on isolate restart and is not shared).
 */
export async function takeDailyCall(env: Env, now = Date.now()): Promise<boolean> {
  const day = utcDay(now)
  const limit = dailyLimit(env)
  if (env.DAILY_CAP) {
    try {
      const stub = env.DAILY_CAP.get(env.DAILY_CAP.idFromName('global'))
      const res = await stub.fetch(`https://cap.internal/take?day=${day}&limit=${limit}`, { method: 'POST' })
      const j = (await res.json()) as { ok?: boolean }
      return j.ok === true
    } catch {
      // fall through to memory (fail closed on the cap value, not open)
    }
  }
  if (memDay.day !== day) {
    memDay.day = day
    memDay.n = 0
  }
  if (memDay.n >= limit) return false
  memDay.n++
  return true
}

/** Test helper. */
export function resetGuards(): void {
  memHits.clear()
  memDay.day = ''
  memDay.n = 0
}

/* ---------- Turnstile ---------- */

export function isLocalHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]' || hostname.endsWith('.localhost')
}

/** Verifies a Turnstile token. Skipped (true) when no secret is set or the request is on a local host. */
export async function verifyTurnstile(env: Env, token: string | undefined, ip: string, hostname: string, fetchFn: typeof fetch = fetch): Promise<boolean> {
  if (!env.TURNSTILE_SECRET || isLocalHost(hostname)) return true
  if (!token) return false
  try {
    const form = new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token })
    if (ip && ip !== 'unknown') form.set('remoteip', ip)
    const res = await fetchFn('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form, signal: AbortSignal.timeout(8000) })
    const j = (await res.json()) as { success?: boolean }
    return j.success === true
  } catch {
    return false
  }
}
