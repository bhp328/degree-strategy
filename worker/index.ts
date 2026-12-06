/**
 * Degree Strategy Worker.
 *
 *   GET  /api/health   which providers are configured (booleans only, no secrets)
 *   POST /api/analyze  AnalyzeRequest -> ApiResult<StrategyResponse>
 *   POST /api/revise   ReviseRequest  -> ApiResult<ReviseResponse>   (user change or automatic repair)
 *
 * Protections, in order: method/path, body size cap (24 KB), JSON + schema validation (zod, with max
 * lengths), control-character stripping, Turnstile (only when TURNSTILE_SECRET is set and the host is
 * not local), per-IP rate limit, global daily cap, then the provider chain.
 *
 * Privacy: request bodies and model outputs are never logged or stored. The only per-request state is
 * an IP-keyed rate-limit counter (binding or memory) and a daily integer counter.
 */
import { buildAnalyzeMessages, buildReviseMessages } from '../src/ai/prompt.ts'
import {
  AnalyzeRequestSchema,
  ReviseRequestSchema,
  jsonSchemaFor,
  parseReviseResponse,
  parseStrategyResponse,
  type ApiErr,
  type ApiOk,
  type ProviderMeta,
} from '../src/ai/schema.ts'
import type { Env } from './env.ts'
import { HttpError, MAX_BODY_BYTES, dailyLimit, deepSanitize, rateLimitOk, readLimitedText, takeDailyCall, verifyTurnstile } from './guard.ts'
import { callChain, configured, providerChain, type Accept, type ChainResult, type LlmRequest } from './providers.ts'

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

function maxOutputTokens(env: Env): number {
  const n = Number(env.MAX_OUTPUT_TOKENS)
  return Number.isFinite(n) && n >= 1000 && n <= 16000 ? Math.floor(n) : 7000
}

function health(env: Env): Response {
  const ok = configured(env)
  return json({
    ok: true,
    providers: ok,
    chain: providerChain(env).map((s) => ({ provider: s.provider, model: s.model })),
    turnstile: Boolean(env.TURNSTILE_SECRET),
    rateLimit: env.RATE_LIMITER ? 'binding' : 'memory',
    dailyCap: { limit: dailyLimit(env), backend: env.DAILY_CAP ? 'durable-object' : 'memory' },
    maxBodyBytes: MAX_BODY_BYTES,
  })
}

async function readJson(request: Request): Promise<unknown> {
  const ct = request.headers.get('content-type') ?? ''
  if (!/application\/json/i.test(ct)) throw new HttpError(415, 'unsupported_media_type', 'Send application/json.')
  const text = await readLimitedText(request)
  try {
    return JSON.parse(text)
  } catch {
    throw new HttpError(400, 'bad_json', 'Body is not valid JSON.')
  }
}

async function guarded(request: Request, env: Env, token: string | undefined, deps: Deps): Promise<void> {
  const url = new URL(request.url)
  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown'
  if (!(await verifyTurnstile(env, token, ip, url.hostname, deps.fetchFn))) throw new HttpError(403, 'turnstile_failed', 'Human verification failed. Reload the page and try again.')
  if (!(await rateLimitOk(env, ip, deps.now?.()))) throw new HttpError(429, 'rate_limited', 'Too many requests. Wait a minute and try again.')
  if (!(await takeDailyCall(env, deps.now?.()))) throw new HttpError(429, 'daily_cap', 'The free daily AI budget is used up. Findings that do not need AI still work; try again tomorrow (UTC).')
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

async function runModel<T>(env: Env, deps: Deps, req: LlmRequest, accept: Accept<T>): Promise<Response> {
  if (providerChain(env).length === 0) return fail(503, 'no_provider', 'No AI provider is configured on the server.')
  const run = deps.callChain ?? callChain
  const result = await run(env, req, accept, { fetchFn: deps.fetchFn, now: deps.now })
  if (!result.ok) {
    if (result.failed.length && result.failed.every((attempt) => attempt.reason === 'http_429')) {
      return Response.json({ ok: false, error: 'provider_rate_limit', message: 'The AI provider is throttling requests.', failed: result.failed }, { status: 429, headers: { ...HEADERS, 'retry-after': String(Math.max(1, ...result.failed.map((attempt) => attempt.retryAfterSeconds ?? 60))) } })
    }
    return fail(503, 'ai_unavailable', 'All AI providers failed or are busy. Showing findings that do not need AI.', { failed: result.failed })
  }
  const body: ApiOk<T> = { ok: true, data: result.data, meta: toMeta(result) }
  return json(body)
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
    if (path !== '/api/analyze' && path !== '/api/revise') throw new HttpError(404, 'not_found', 'Unknown endpoint.')
    if (request.method !== 'POST') throw new HttpError(405, 'method_not_allowed', 'POST only.')

    const raw = deepSanitize(await readJson(request))

    if (path === '/api/analyze') {
      const parsed = AnalyzeRequestSchema.safeParse(raw)
      if (!parsed.success) throw new HttpError(400, 'invalid_request', `Invalid request: ${parsed.error.issues[0]?.path.join('.') ?? ''} ${parsed.error.issues[0]?.message ?? ''}`.trim())
      await guarded(request, env, parsed.data.turnstileToken, deps)
      const m = buildAnalyzeMessages(parsed.data)
      return await runModel(env, deps, { ...m, schema: jsonSchemaFor('strategy'), schemaName: 'strategy_response', maxOutputTokens: maxOutputTokens(env) }, (t) => {
        const r = parseStrategyResponse(t)
        return r.ok && r.data.strategies.length === 0 ? { ok: false, error: 'no strategies' } : r
      })
    }

    const parsed = ReviseRequestSchema.safeParse(raw)
    if (!parsed.success) throw new HttpError(400, 'invalid_request', `Invalid request: ${parsed.error.issues[0]?.path.join('.') ?? ''} ${parsed.error.issues[0]?.message ?? ''}`.trim())
    await guarded(request, env, parsed.data.turnstileToken, deps)
    const m = buildReviseMessages(parsed.data)
    return await runModel(env, deps, { ...m, schema: jsonSchemaFor('revise'), schemaName: 'revise_response', maxOutputTokens: Math.min(maxOutputTokens(env), parsed.data.maxTokens ?? Infinity) }, parseReviseResponse)
  } catch (e) {
    if (e instanceof HttpError) return fail(e.status, e.code, e.message)
    // Never include the error text: it could echo request content.
    return fail(500, 'internal_error', 'Unexpected server error.')
  }
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return handle(request, env)
  },
}
