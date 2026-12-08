import type { AnalyzeRequest, ReviseRequest } from './apiTypes'
import type { AdviseRequest, StrategyRequest } from '../ai/schema'
import { hasAiConsents, hasConsent, markConsentNeeded } from './consent'
import { getTurnstileToken } from './turnstile'

export type ApiErrorKind = 'quota' | 'unavailable' | 'network' | 'timeout' | 'invalid' | 'input' | 'aborted'

export class ApiError extends Error {
  kind: ApiErrorKind
  status?: number
  retryAfterSeconds?: number
  /** Server error code, e.g. consent_required, daily_user_limit, daily_cap, ai_unavailable. */
  code?: string
  /** A free-mode provider could still answer if the student agrees to the consent line. */
  consentAvailable?: boolean
  constructor(kind: ApiErrorKind, message: string, status?: number) {
    super(message)
    this.name = 'ApiError'
    this.kind = kind
    this.status = status
  }
}

export interface ApiData {
  data: unknown
  provider?: string
  model?: string
}

const TIMEOUT_MS = 100_000

function classify(status: number, code: string): ApiErrorKind {
  if (status === 429 || /quota|rate.?limit|limit|exhaust|too.?many/i.test(code)) return 'quota'
  if (status === 400 || status === 413 || status === 422 || /invalid.?(?:input|request)|bad.?request|too.?large|validation/i.test(code)) return 'input'
  if (/invalid.?(?:output|response)|schema|parse/i.test(code)) return 'invalid'
  return 'unavailable'
}

/** Adds what the worker expects beside the request: the stored consent flag and a fresh Turnstile token (only when configured). */
async function withGuards(body: unknown): Promise<unknown> {
  if (!body || typeof body !== 'object') return body
  const extra: Record<string, unknown> = {}
  if (hasConsent()) extra.consent = true
  const token = await getTurnstileToken()
  if (token) extra.turnstileToken = token
  return Object.keys(extra).length > 0 ? { ...body, ...extra } : body
}

async function postOnce(path: string, rawBody: unknown, signal?: AbortSignal): Promise<ApiData> {
  // nothing reaches an AI without the student's consent to send (the UI asks first; this is the backstop)
  if (!hasAiConsents()) throw new ApiError('input', 'send_consent_required')
  const body = await withGuards(rawBody)
  if (signal?.aborted) throw new ApiError('aborted', 'aborted')
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(new DOMException('timeout', 'TimeoutError')), TIMEOUT_MS)
  const onAbort = (): void => ctl.abort(signal?.reason)
  if (signal?.aborted) onAbort()
  else signal?.addEventListener('abort', onAbort)
  try {
    let res: Response
    try {
      res = await fetch(path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: ctl.signal,
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      })
    } catch (e) {
      if (signal?.aborted) throw new ApiError('aborted', 'aborted')
      if ((e as { name?: string })?.name === 'TimeoutError' || (e as { name?: string })?.name === 'AbortError') throw new ApiError('timeout', 'timeout')
      throw new ApiError('network', 'network')
    }
    let json: unknown = null
    try {
      json = await res.json()
    } catch {
      json = null
    }
    const j = (json && typeof json === 'object' ? json : {}) as Record<string, unknown>
    if (!res.ok || j.ok === false) {
      const code = typeof j.error === 'string' ? j.error : typeof j.message === 'string' ? j.message : ''
      const error = new ApiError(classify(res.status, code), code || `HTTP ${res.status}`, res.status)
      if (typeof j.error === 'string') error.code = j.error
      if (j.consentAvailable === true || j.error === 'consent_required') {
        error.consentAvailable = true
        markConsentNeeded()
      }
      const retry = Number(res.headers.get('retry-after'))
      if (Number.isFinite(retry) && retry > 0) error.retryAfterSeconds = retry
      throw error
    }
    const meta = (j.meta && typeof j.meta === 'object' ? j.meta : {}) as Record<string, unknown>
    return {
      data: 'data' in j ? j.data : j,
      provider: typeof meta.provider === 'string' ? meta.provider : undefined,
      model: typeof meta.model === 'string' ? meta.model : undefined,
    }
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
}

/** Retry one provider throttle only, honoring its reset time and the user's cancellation. */
async function post(path: string, body: unknown, signal?: AbortSignal): Promise<ApiData> {
  try {
    return await postOnce(path, body, signal)
  } catch (error) {
    if (!(error instanceof ApiError) || error.message !== 'provider_rate_limit' || !error.retryAfterSeconds || error.retryAfterSeconds > 30) throw error
    await new Promise<void>((resolve, reject) => {
      const cancel = () => {
        clearTimeout(timer)
        signal?.removeEventListener('abort', cancel)
        reject(new ApiError('aborted', 'aborted'))
      }
      const timer = setTimeout(() => {
        signal?.removeEventListener('abort', cancel)
        resolve()
      }, Math.ceil(error.retryAfterSeconds! * 1000) + 250)
      if (signal?.aborted) cancel()
      else signal?.addEventListener('abort', cancel, { once: true })
    })
    return postOnce(path, body, signal)
  }
}

export const analyze = (req: AnalyzeRequest, signal?: AbortSignal): Promise<ApiData> => post('/api/analyze', req, signal)
export const revise = (req: ReviseRequest, signal?: AbortSignal): Promise<ApiData> => post('/api/revise', req, signal)
/**
 * Same request, same answer: successful advice is kept in memory for this page (never on disk or a server), so pressing
 * "AI 상담 받기" again with unchanged answers spends no free-tier quota. Cleared by "내 데이터 지우기".
 */
const adviseCache = new Map<string, ApiData>()
const ADVISE_CACHE_MAX = 20
export const clearAdviseCache = (): void => adviseCache.clear()
export async function advise(req: AdviseRequest, signal?: AbortSignal): Promise<ApiData> {
  const key = JSON.stringify({ ...req, turnstileToken: undefined })
  const hit = adviseCache.get(key)
  if (hit) return hit
  const out = await post('/api/advise', req, signal)
  if (adviseCache.size >= ADVISE_CACHE_MAX) adviseCache.delete(adviseCache.keys().next().value as string)
  adviseCache.set(key, out)
  return out
}

/** v3 strategy document (create, repair, follow-up). Long answers: the worker allows up to 16k output tokens. */
export const strategy = (req: StrategyRequest, signal?: AbortSignal): Promise<ApiData> => post('/api/strategy', req, signal)

export async function health(): Promise<{ ok: boolean; provider?: string }> {
  try {
    const r = await fetch('/api/health', { credentials: 'omit' })
    if (!r.ok) return { ok: false }
    const j = (await r.json().catch(() => ({}))) as Record<string, unknown>
    return { ok: j.ok !== false, provider: typeof j.provider === 'string' ? j.provider : undefined }
  } catch {
    return { ok: false }
  }
}
