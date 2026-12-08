/**
 * Degree Strategy Worker.
 *
 *   GET  /api/health   which providers are configured (booleans only, no secrets)
 *   POST /api/analyze  AnalyzeRequest -> ApiResult<StrategyResponse>
 *   POST /api/revise   ReviseRequest  -> ApiResult<ReviseResponse>   (user change or automatic repair)
 *   POST /api/cases, DELETE /api/cases, POST /api/feedback   opt-in storage in D1 (storage.ts)
 *
 * Protections, in order: method/path, body size cap (24 KB), JSON + schema validation (zod, with max
 * lengths), control-character stripping, per-IP rate limit (per endpoint), provider eligibility (consent
 * mode), Turnstile (only when TURNSTILE_SECRET is set and the host is not local), per-IP and global daily
 * budgets, then the provider chain.
 *
 * Consent mode: providers whose terms allow training or human review of inputs (Gemini on a free key) are
 * skipped unless the request carries consent:true. See providers.ts (DataClass).
 *
 * Privacy: AI request bodies and model outputs are never logged or stored. Only the storage endpoints write,
 * and only what the student explicitly sends there (storage.ts). The only per-request state is
 * an IP-keyed rate-limit counter (binding or memory) and a daily integer counter.
 */
import { buildAdviseMessages, buildAnalyzeMessages, buildReviseMessages, buildStrategyMessages } from '../src/ai/prompt.ts'
import {
  AdviseRequestSchema,
  AnalyzeRequestSchema,
  parseAdviseResponse,
  ReviseRequestSchema,
  jsonSchemaFor,
  parseReviseResponse,
  parseStrategyResponse,
  parseStrategyDoc,
  StrategyRequestSchema,
  type ApiErr,
  type ApiOk,
  type ProviderMeta,
} from '../src/ai/schema.ts'
import type { Env } from './env.ts'
import { HttpError, MAX_BODY_BYTES, callUnits, clientKey, dailyLimit, deepSanitize, isLocalHost, rateLimitOk, readLimitedText, takeBudget, userDailyUnits, verifyTurnstile, type Endpoint } from './guard.ts'
import { MAX_CASE_BYTES, MAX_DELETE_BYTES, MAX_FEEDBACK_BYTES, deleteByToken, purgeExpired, retentionDays, saveCase, saveFeedback } from './storage.ts'
import { callChain, configured, consentGated, dataClassOf, geminiTier, providerChain, type Accept, type ChainResult, type LlmRequest } from './providers.ts'

export { DailyCap } from './dailyCap.ts'

export interface Deps {
  callChain?: typeof callChain
  fetchFn?: typeof fetch
  now?: () => number
}

const HEADERS = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: HEADERS })
}
function fail(status: number, error: string, message: string, extra: Partial<ApiErr> = {}): Response {
  const body: ApiErr = { ok: false, error, message, ...extra }
  return json(body, status)
}

/** Request body limit for /api/strategy (context + facts + reference plans + the previous document). */
export const STRATEGY_BODY_BYTES = 64 * 1024

/** The strategy document is long (full schedule, branches, calendar): at least 12k output tokens, at most 16k. */
function docOutputTokens(env: Env): number {
  return Math.min(16000, Math.max(12000, maxOutputTokens(env)))
}

function maxOutputTokens(env: Env): number {
  const n = Number(env.MAX_OUTPUT_TOKENS)
  return Number.isFinite(n) && n >= 1000 && n <= 16000 ? Math.floor(n) : 7000
}

function health(env: Env): Response {
  const ok = configured(env)
  return json({
    ok: true,
    providers: ok,
    chain: providerChain(env, true).map((s) => ({ provider: s.provider, model: s.model, dataClass: dataClassOf(env, s.provider), needsConsent: dataClassOf(env, s.provider) === 'free-train' })),
    consentGated: consentGated(env),
    geminiTier: geminiTier(env),
    /** Providers that can run without consent. Empty means every AI call needs consent (or AI is off). */
    openChain: [...new Set(providerChain(env).map((s) => s.provider))],
    turnstile: Boolean(env.TURNSTILE_SECRET),
    rateLimit: env.RATE_LIMITER ? 'binding' : 'memory',
    dailyCap: { limit: dailyLimit(env), userUnits: userDailyUnits(env), backend: env.DAILY_CAP ? 'durable-object' : 'memory (local only; production fails closed)' },
    maxBodyBytes: MAX_BODY_BYTES,
    storage: { enabled: Boolean(env.DB), retentionDays: retentionDays(env) },
  })
}

async function readJson(request: Request, max = MAX_BODY_BYTES): Promise<unknown> {
  const ct = request.headers.get('content-type') ?? ''
  if (!/application\/json/i.test(ct)) throw new HttpError(415, 'unsupported_media_type', 'Send application/json.')
  const text = await readLimitedText(request, max)
  try {
    return JSON.parse(text)
  } catch {
    throw new HttpError(400, 'bad_json', 'Body is not valid JSON.')
  }
}

interface GuardInput {
  endpoint: Endpoint
  token: string | undefined
  consent: boolean
  mode?: 'user' | 'repair'
}

async function guarded(request: Request, env: Env, g: GuardInput, deps: Deps): Promise<void> {
  const url = new URL(request.url)
  const ip = clientKey(request)
  if (!(await rateLimitOk(env, ip, g.endpoint, deps.now?.()))) throw new HttpError(429, 'rate_limited', 'Too many requests. Wait a minute and try again.')
  // Eligibility before Turnstile and budgets: a refused call spends neither a token nor budget.
  if (providerChain(env, true).length === 0) throw new HttpError(503, 'no_provider', 'No AI provider is configured on the server.')
  if (providerChain(env, g.consent).length === 0) throw new HttpError(403, 'consent_required', 'Free mode needs your consent before your credit information is sent to Google.', { consentAvailable: true })
  if (!(await verifyTurnstile(env, g.token, ip, url.hostname, deps.fetchFn))) throw new HttpError(403, 'turnstile_failed', 'Human verification failed. Reload the page and try again.')
  const budget = await takeBudget(env, { ip, units: callUnits(g.endpoint, g.mode), local: isLocalHost(url.hostname), now: deps.now?.() })
  if (!budget.ok) throw new HttpError(budget.status, budget.code, budget.message)
}

function toMeta<T>(r: Extract<ChainResult<T>, { ok: true }>): ProviderMeta {
  return {
    provider: r.output.provider,
    model: r.output.model,
    latencyMs: r.latencyMs,
    inputTokens: r.output.inputTokens,
    outputTokens: r.output.outputTokens,
    failed: r.failed.length > 0 ? r.failed : undefined,
  }
}

async function runModel<T>(env: Env, deps: Deps, req: LlmRequest, accept: Accept<T>, consent: boolean): Promise<Response> {
  if (providerChain(env, consent).length === 0) return fail(503, 'no_provider', 'No AI provider is configured on the server.')
  const run = deps.callChain ?? callChain
  const result = await run(env, req, accept, { fetchFn: deps.fetchFn, now: deps.now, consent })
  if (!result.ok) {
    // Free-mode providers were not tried: tell the UI it may offer "consent and continue with free mode".
    const consentAvailable = !consent && consentGated(env).length > 0
    if (result.failed.length && result.failed.every((attempt) => attempt.reason === 'http_429')) {
      return Response.json({ ok: false, error: 'provider_rate_limit', message: 'The AI provider is throttling requests.', failed: result.failed, ...(consentAvailable ? { consentAvailable } : {}) }, { status: 429, headers: { ...HEADERS, 'retry-after': String(Math.max(1, ...result.failed.map((attempt) => attempt.retryAfterSeconds ?? 60))) } })
    }
    return fail(503, 'ai_unavailable', 'All AI providers failed or are busy. Showing findings that do not need AI.', { failed: result.failed, ...(consentAvailable ? { consentAvailable } : {}) })
  }
  const body: ApiOk<T> = { ok: true, data: result.data, meta: toMeta(result) }
  return json(body)
}

/**
 * Storage endpoints share the guard's size cap, control-character stripping, per-IP rate limit and Turnstile
 * (when configured). They spend no AI budget and need no provider.
 */
async function storageRoute(request: Request, env: Env, path: '/api/cases' | '/api/feedback', deps: Deps): Promise<Response> {
  const isCases = path === '/api/cases'
  const allowed = isCases ? ['POST', 'DELETE'] : ['POST']
  if (!allowed.includes(request.method)) throw new HttpError(405, 'method_not_allowed', `${allowed.join(' or ')} only.`)
  const del = request.method === 'DELETE'
  const raw = deepSanitize(await readJson(request, del ? MAX_DELETE_BYTES : isCases ? MAX_CASE_BYTES : MAX_FEEDBACK_BYTES)) as Record<string, unknown> | null
  const url = new URL(request.url)
  const ip = clientKey(request)
  if (!(await rateLimitOk(env, ip, isCases ? 'cases' : 'feedback', deps.now?.()))) throw new HttpError(429, 'rate_limited', 'Too many requests. Wait a minute and try again.')
  const token = raw && typeof raw === 'object' && typeof raw.turnstileToken === 'string' ? raw.turnstileToken : undefined
  if (!(await verifyTurnstile(env, token, ip, url.hostname, deps.fetchFn))) throw new HttpError(403, 'turnstile_failed', 'Human verification failed. Reload the page and try again.')
  const now = deps.now?.() ?? Date.now()
  if (del) return deleteByToken(raw, env)
  return isCases ? saveCase(raw, env, now) : saveFeedback(raw, env, now)
}

export async function handle(request: Request, env: Env, deps: Deps = {}): Promise<Response> {
  const url = new URL(request.url)
  const path = url.pathname.replace(/\/+$/, '') || '/'

  if (!path.startsWith('/api/')) {
    if (env.ASSETS) return env.ASSETS.fetch(request)
    return fail(404, 'not_found', 'Not found.')
  }
  try {
    if (path === '/api/health') {
      if (request.method !== 'GET') throw new HttpError(405, 'method_not_allowed', 'GET only.')
      return health(env)
    }
    if (path === '/api/cases' || path === '/api/feedback') return await storageRoute(request, env, path, deps)
    if (path !== '/api/analyze' && path !== '/api/revise' && path !== '/api/advise' && path !== '/api/strategy') throw new HttpError(404, 'not_found', 'Unknown endpoint.')
    if (request.method !== 'POST') throw new HttpError(405, 'method_not_allowed', 'POST only.')

    // the strategy document carries the previous document on follow-ups: a larger body limit for that endpoint only
    const raw = deepSanitize(await readJson(request, path === '/api/strategy' ? STRATEGY_BODY_BYTES : MAX_BODY_BYTES))

    if (path === '/api/strategy') {
      // v3: the AI writes the whole strategy document; the client verifies it with code and may send it back once.
      const parsed = StrategyRequestSchema.safeParse(raw)
      if (!parsed.success) throw new HttpError(400, 'invalid_request', `Invalid request: ${parsed.error.issues[0]?.path.join('.') ?? ''} ${parsed.error.issues[0]?.message ?? ''}`.trim())
      const consent = parsed.data.consent === true
      await guarded(request, env, { endpoint: 'analyze', token: parsed.data.turnstileToken, consent }, deps)
      const m = buildStrategyMessages(parsed.data)
      return await runModel(env, deps, { ...m, schema: jsonSchemaFor('doc'), schemaName: 'strategy_document', maxOutputTokens: docOutputTokens(env) }, (t) => {
        const r = parseStrategyDoc(t)
        return r.ok && r.data.schedule.length === 0 ? { ok: false, error: 'no schedule' } : r
      }, consent)
    }

    if (path === '/api/analyze') {
      const parsed = AnalyzeRequestSchema.safeParse(raw)
      if (!parsed.success) throw new HttpError(400, 'invalid_request', `Invalid request: ${parsed.error.issues[0]?.path.join('.') ?? ''} ${parsed.error.issues[0]?.message ?? ''}`.trim())
      const consent = parsed.data.consent === true
      await guarded(request, env, { endpoint: 'analyze', token: parsed.data.turnstileToken, consent }, deps)
      const m = buildAnalyzeMessages(parsed.data)
      return await runModel(env, deps, { ...m, schema: jsonSchemaFor('strategy'), schemaName: 'strategy_response', maxOutputTokens: maxOutputTokens(env) }, (t) => {
        const r = parseStrategyResponse(t)
        return r.ok && r.data.strategies.length === 0 ? { ok: false, error: 'no strategies' } : r
      }, consent)
    }

    if (path === '/api/advise') {
      // v2: code built the plans; the model only advises (short output). Costs the same budget as an analysis.
      const parsed = AdviseRequestSchema.safeParse(raw)
      if (!parsed.success) throw new HttpError(400, 'invalid_request', `Invalid request: ${parsed.error.issues[0]?.path.join('.') ?? ''} ${parsed.error.issues[0]?.message ?? ''}`.trim())
      const consent = parsed.data.consent === true
      await guarded(request, env, { endpoint: 'analyze', token: parsed.data.turnstileToken, consent }, deps)
      const m = buildAdviseMessages(parsed.data)
      return await runModel(env, deps, { ...m, schema: jsonSchemaFor('advise'), schemaName: 'advise_response', maxOutputTokens: Math.min(maxOutputTokens(env), 6000) }, (t) => {
        const r = parseAdviseResponse(t)
        return r.ok && r.data.options.length === 0 ? { ok: false, error: 'no options' } : r
      }, consent)
    }

    const parsed = ReviseRequestSchema.safeParse(raw)
    if (!parsed.success) throw new HttpError(400, 'invalid_request', `Invalid request: ${parsed.error.issues[0]?.path.join('.') ?? ''} ${parsed.error.issues[0]?.message ?? ''}`.trim())
    const consent = parsed.data.consent === true
    await guarded(request, env, { endpoint: 'revise', token: parsed.data.turnstileToken, consent, mode: parsed.data.mode }, deps)
    const m = buildReviseMessages(parsed.data)
    return await runModel(env, deps, { ...m, schema: jsonSchemaFor('revise'), schemaName: 'revise_response', maxOutputTokens: Math.min(maxOutputTokens(env), parsed.data.maxTokens ?? Infinity) }, parseReviseResponse, consent)
  } catch (e) {
    if (e instanceof HttpError) return fail(e.status, e.code, e.message, e.extra as Partial<ApiErr>)
    // Never include the error text: it could echo request content.
    return fail(500, 'internal_error', 'Unexpected server error.')
  }
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return handle(request, env)
  },
  /** Daily cron (wrangler.jsonc triggers): removes expired cases and feedback. */
  async scheduled(_controller: unknown, env: Env): Promise<void> {
    await purgeExpired(env)
  },
}
