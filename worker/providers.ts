import type { Env } from './env.ts'

/**
 * Provider chain: PatriotAI (Mason gateway) / Gemini (REST) / Workers AI (binding) / Groq (OpenAI-compatible REST), in the order of
 * env.PROVIDER_ORDER. Unconfigured providers are skipped. Any failure (429, 5xx, timeout, network,
 * empty/invalid output) moves on to the next slot. Keys come only from env/secrets.
 * Nothing here logs or stores prompts or responses.
 */

export type ProviderId = 'gemini' | 'workers-ai' | 'groq' | 'patriotai' | 'openrouter'

/**
 * PatriotAI: Mason's Azure API Management gateway (institutional access granted to the owner).
 * GPT models go through the Azure OpenAI v1 route (`api-key` header); Claude models through the
 * Anthropic Messages route (`x-api-key`). Found by probing with synthetic prompts on 2026-12-07.
 */
interface PatriotEnv {
  PATRIOTAI_ENDPOINT?: string
  PATRIOTAI_API_KEY?: string
  /** Comma list, tried in order. Default: gpt-5.4,claude-sonnet-4-6 (GPT is 2-3x faster in docs/research/model-eval-2026-12-07.md) */
  PATRIOTAI_MODEL?: string
  /** Per-attempt timeout in ms (default 55000; these models write the full plan in one go). */
  PATRIOTAI_TIMEOUT_MS?: string
}
const penv = (env: Env): PatriotEnv => env as unknown as PatriotEnv

/** OpenRouter (OpenAI-compatible). Free ":free" models only; consent-gated. */
interface OpenRouterEnv {
  OPENROUTER_API_KEY?: string
  /** Comma list, tried in order. */
  OPENROUTER_MODEL?: string
}
const oenv = (env: Env): OpenRouterEnv => env as unknown as OpenRouterEnv

/**
 * Whether the student must agree first (owner decision 2026-12-07, docs/DIRECTIVES.md #9):
 *  - 'no-train'   runs without consent: PatriotAI (Mason's service), Workers AI, Gemini with a PAID key.
 *  - 'free-train' free-mode services, run only when the request carries consent:true: Gemini FREE tier (inputs may
 *                 train and be read by reviewers), Groq and OpenRouter free models (third-party free tiers).
 */
export type DataClass = 'no-train' | 'free-train'

export interface LlmRequest {
  system: string
  user: string
  /** JSON Schema of the expected object. */
  schema: Record<string, unknown>
  schemaName: string
  maxOutputTokens: number
}

export interface LlmOutput {
  text: string
  provider: ProviderId
  model: string
  inputTokens?: number
  outputTokens?: number
}

export interface Slot {
  provider: ProviderId
  model: string
}

export interface FailedAttempt {
  provider: string
  model: string
  reason: string
  retryAfterSeconds?: number
}

export const DEFAULT_ORDER: ProviderId[] = ['patriotai', 'gemini', 'groq', 'openrouter']
export const DEFAULT_GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']
export const DEFAULT_GROQ_MODEL = 'openai/gpt-oss-120b'
export const DEFAULT_PATRIOTAI_MODELS = ['gpt-5.4', 'claude-sonnet-4-6']
/** OpenRouter free models (checked 2026-12-07 at openrouter.ai/api/v1/models; the free list changes, override with OPENROUTER_MODEL). */
export const DEFAULT_OPENROUTER_MODELS = ['google/gemma-4-31b-it:free', 'google/gemma-4-26b-a4b-it:free']
export const DEFAULT_PATRIOTAI_TIMEOUT_MS = 55_000
export const DEFAULT_WORKERS_AI_MODEL = '@cf/google/gemma-4-26b-a4b-it'
export const DEFAULT_TIMEOUT_MS = 25_000
/** Total wall-clock budget for the whole chain; no new attempt starts after this. */
export const CHAIN_DEADLINE_MS = 60_000

class ProviderError extends Error {
  readonly reason: string
  readonly status: number | undefined
  retryAfterSeconds?: number
  constructor(reason: string, status?: number) {
    super(reason)
    this.reason = reason
    this.status = status
  }
}

/* ---------- configuration ---------- */

function parseOrder(raw: string | undefined): ProviderId[] {
  const out: ProviderId[] = []
  for (const part of (raw ?? '').split(',')) {
    const p = part.trim().toLowerCase()
    const id: ProviderId | null = p === 'gemini' ? 'gemini' : p === 'groq' ? 'groq' : p === 'openrouter' ? 'openrouter' : p === 'patriotai' || p === 'patriot' ? 'patriotai' : p === 'workers-ai' || p === 'workersai' || p === 'cloudflare' ? 'workers-ai' : null
    if (id && !out.includes(id)) out.push(id)
  }
  return out.length > 0 ? out : DEFAULT_ORDER
}

function models(raw: string | undefined, dflt: string[]): string[] {
  const m = (raw ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  return m.length > 0 ? m : dflt
}

export function configured(env: Env): Record<ProviderId, boolean> {
  const usableKey = (key: string | undefined) => /^[!-~]+$/.test(key ?? '')
  const pe = penv(env)
  return {
    gemini: usableKey(env.GEMINI_API_KEY),
    groq: usableKey(env.GROQ_API_KEY),
    openrouter: usableKey(oenv(env).OPENROUTER_API_KEY),
    'workers-ai': Boolean(env.AI),
    patriotai: usableKey(pe.PATRIOTAI_API_KEY) && /^https:\/\/[^\s]+$/.test(pe.PATRIOTAI_ENDPOINT?.trim() ?? ''),
  }
}

/** Ordered attempts that can actually run with this environment. Consent-gated providers are left out unless `consent` is true. */
export function providerChain(env: Env, consent = false): Slot[] {
  const ok = configured(env)
  const slots: Slot[] = []
  for (const id of parseOrder(env.PROVIDER_ORDER)) {
    if (!ok[id]) continue
    if (!consent && dataClassOf(env, id) === 'free-train') continue
    if (id === 'gemini') for (const m of models(env.GEMINI_MODEL, DEFAULT_GEMINI_MODELS)) slots.push({ provider: id, model: m })
    else if (id === 'patriotai') for (const m of models(penv(env).PATRIOTAI_MODEL, DEFAULT_PATRIOTAI_MODELS)) slots.push({ provider: id, model: m })
    else if (id === 'groq') slots.push({ provider: id, model: env.GROQ_MODEL?.trim() || DEFAULT_GROQ_MODEL })
    else if (id === 'openrouter') for (const m of models(oenv(env).OPENROUTER_MODEL, DEFAULT_OPENROUTER_MODELS)) slots.push({ provider: id, model: m })
    else slots.push({ provider: id, model: env.WORKERS_AI_MODEL?.trim() || DEFAULT_WORKERS_AI_MODEL })
  }
  return slots
}

/** GEMINI_TIER=paid declares the key is on a billed project. Anything else (or unset) is treated as free, the safe default. */
export function geminiTier(env: Env): 'free' | 'paid' {
  return env.GEMINI_TIER?.trim().toLowerCase() === 'paid' ? 'paid' : 'free'
}

export function dataClassOf(env: Env, id: ProviderId): DataClass {
  if (id === 'groq' || id === 'openrouter') return 'free-train'
  return id === 'gemini' && geminiTier(env) !== 'paid' ? 'free-train' : 'no-train'
}

/** Configured providers that need the student's consent before they may receive a request. */
export function consentGated(env: Env): ProviderId[] {
  const ok = configured(env)
  return parseOrder(env.PROVIDER_ORDER).filter((id) => ok[id] && dataClassOf(env, id) === 'free-train')
}

const timeoutOf = (env: Env): number => {
  const n = Number(env.PROVIDER_TIMEOUT_MS)
  return Number.isFinite(n) && n >= 1000 ? n : DEFAULT_TIMEOUT_MS
}

/* ---------- Gemini ---------- */

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[]
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number }
}

async function callGemini(env: Env, model: string, req: LlmRequest, fetchFn: typeof fetch): Promise<LlmOutput> {
  const base = env.GEMINI_API_BASE ?? 'https://generativelanguage.googleapis.com'
  const url = `${base}/v1beta/models/${encodeURIComponent(model)}:generateContent`
  const level = env.GEMINI_THINKING_LEVEL?.trim() || 'low'
  // Attempt 1: full config. 400 -> drop thinking config. 400 -> drop the schema (JSON mode only).
  const variants = [{ thinking: true, schema: true }, { thinking: false, schema: true }, { thinking: false, schema: false }]
  let lastStatus: number | undefined
  for (const v of variants) {
    const generationConfig: Record<string, unknown> = {
      responseMimeType: 'application/json',
      maxOutputTokens: req.maxOutputTokens,
      temperature: 0.4,
    }
    if (v.schema) generationConfig['responseJsonSchema'] = req.schema
    if (v.thinking) generationConfig['thinkingConfig'] = { thinkingLevel: level }
    const res = await fetchFn(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY ?? '' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: req.system }] },
        contents: [{ role: 'user', parts: [{ text: req.user }] }],
        generationConfig,
      }),
      signal: AbortSignal.timeout(timeoutOf(env)),
    })
    lastStatus = res.status
    if (res.status === 400) continue
    if (!res.ok) throw new ProviderError(`http_${res.status}`, res.status)
    const j = (await res.json()) as GeminiResponse
    const cand = j.candidates?.[0]
    const text = (cand?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? '').join('')
    if (!text.trim()) throw new ProviderError(`empty_${cand?.finishReason ?? 'output'}`)
    if (cand?.finishReason === 'MAX_TOKENS') throw new ProviderError('truncated')
    const u = j.usageMetadata
    return {
      text,
      provider: 'gemini',
      model,
      inputTokens: u?.promptTokenCount,
      outputTokens: u?.candidatesTokenCount !== undefined ? u.candidatesTokenCount + (u.thoughtsTokenCount ?? 0) : undefined,
    }
  }
  throw new ProviderError(`http_${lastStatus ?? 400}`, lastStatus)
}

/* ---------- Groq ---------- */

interface OpenAiResponse {
  choices?: { message?: { content?: string | null }; finish_reason?: string }[]
  usage?: { prompt_tokens?: number; completion_tokens?: number }
}

const OPENAI_COMPAT = {
  groq: { url: 'https://api.groq.com/openai/v1/chat/completions', key: (env: Env) => env.GROQ_API_KEY ?? '' },
  openrouter: { url: 'https://openrouter.ai/api/v1/chat/completions', key: (env: Env) => oenv(env).OPENROUTER_API_KEY ?? '' },
} as const

async function callOpenAiCompat(provider: keyof typeof OPENAI_COMPAT, env: Env, model: string, req: LlmRequest, fetchFn: typeof fetch): Promise<LlmOutput> {
  const api = OPENAI_COMPAT[provider]
  const variants: Record<string, unknown>[] = [
    { response_format: { type: 'json_schema', json_schema: { name: req.schemaName, strict: false, schema: req.schema } }, ...(model.includes('gpt-oss') ? { reasoning_effort: 'low' } : {}) },
    { response_format: { type: 'json_object' } },
  ]
  let lastStatus: number | undefined
  for (const extra of variants) {
    const res = await fetchFn(api.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${api.key(env)}` },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: req.system },
          { role: 'user', content: req.user },
        ],
        temperature: 0.4,
        max_completion_tokens: req.maxOutputTokens,
        ...extra,
      }),
      signal: AbortSignal.timeout(timeoutOf(env)),
    })
    lastStatus = res.status
    if (res.status === 400) continue
    if (res.status === 429) {
      const error = new ProviderError('http_429', 429)
      const seconds = Number(res.headers.get('retry-after'))
      if (Number.isFinite(seconds) && seconds > 0) error.retryAfterSeconds = Math.ceil(seconds)
      throw error
    }
    if (!res.ok) throw new ProviderError(`http_${res.status}`, res.status)
    const j = (await res.json()) as OpenAiResponse
    const choice = j.choices?.[0]
    const text = choice?.message?.content ?? ''
    if (!text.trim()) throw new ProviderError(`empty_${choice?.finish_reason ?? 'output'}`)
    if (choice?.finish_reason === 'length') throw new ProviderError('truncated')
    return { text, provider, model, inputTokens: j.usage?.prompt_tokens, outputTokens: j.usage?.completion_tokens }
  }
  throw new ProviderError(`http_${lastStatus ?? 400}`, lastStatus)
}

/* ---------- PatriotAI (Azure APIM: OpenAI v1 + Anthropic Messages) ---------- */

const patriotTimeout = (env: Env): number => {
  const n = Number(penv(env).PATRIOTAI_TIMEOUT_MS)
  return Number.isFinite(n) && n >= 1000 ? n : DEFAULT_PATRIOTAI_TIMEOUT_MS
}

function throwForStatus(res: Response): never {
  const error = new ProviderError(`http_${res.status}`, res.status)
  const seconds = Number(res.headers.get('retry-after'))
  if (res.status === 429 && Number.isFinite(seconds) && seconds > 0) error.retryAfterSeconds = Math.ceil(seconds)
  throw error
}

interface AnthropicResponse {
  content?: { type: string; text?: string; input?: unknown }[]
  stop_reason?: string
  usage?: { input_tokens?: number; output_tokens?: number }
}

async function callPatriot(env: Env, model: string, req: LlmRequest, fetchFn: typeof fetch): Promise<LlmOutput> {
  const pe = penv(env)
  const base = (pe.PATRIOTAI_ENDPOINT ?? '').trim().replace(/\/+$/, '')
  const key = pe.PATRIOTAI_API_KEY ?? ''
  const signal = () => AbortSignal.timeout(patriotTimeout(env))
  if (model.toLowerCase().startsWith('claude')) {
    // Structured output via one forced tool call: the tool input is the JSON object.
    const res = await fetchFn(`${base}/anthropic/v1/messages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model,
        max_tokens: req.maxOutputTokens,
        temperature: 0.4,
        system: req.system,
        messages: [{ role: 'user', content: req.user }],
        tools: [{ name: req.schemaName, description: 'Return the answer object.', input_schema: req.schema }],
        tool_choice: { type: 'tool', name: req.schemaName },
      }),
      signal: signal(),
    })
    if (!res.ok) throwForStatus(res)
    const j = (await res.json()) as AnthropicResponse
    if (j.stop_reason === 'max_tokens') throw new ProviderError('truncated')
    const tool = j.content?.find((c) => c.type === 'tool_use')
    const text = tool?.input !== undefined ? JSON.stringify(tool.input) : (j.content ?? []).map((c) => c.text ?? '').join('')
    if (!text.trim() || text === '{}') throw new ProviderError(`empty_${j.stop_reason ?? 'output'}`)
    return { text, provider: 'patriotai', model, inputTokens: j.usage?.input_tokens, outputTokens: j.usage?.output_tokens }
  }
  // OpenAI-compatible (GPT): schema mode, then plain JSON mode if the gateway rejects it.
  const variants: Record<string, unknown>[] = [
    { response_format: { type: 'json_schema', json_schema: { name: req.schemaName, strict: false, schema: req.schema } }, reasoning_effort: 'low' },
    { response_format: { type: 'json_object' } },
  ]
  let lastStatus: number | undefined
  for (const extra of variants) {
    const res = await fetchFn(`${base}/openai/v1/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'api-key': key },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: req.system },
          { role: 'user', content: req.user },
        ],
        // reasoning tokens count against this limit on GPT-5.x: leave room for them on top of the answer
        max_completion_tokens: Math.min(req.maxOutputTokens * 2 + 4000, 64_000),
        ...extra,
      }),
      signal: signal(),
    })
    lastStatus = res.status
    if (res.status === 400) continue
    if (!res.ok) throwForStatus(res)
    const j = (await res.json()) as OpenAiResponse
    const choice = j.choices?.[0]
    const text = choice?.message?.content ?? ''
    if (choice?.finish_reason === 'length') throw new ProviderError('truncated')
    if (!text.trim()) throw new ProviderError(`empty_${choice?.finish_reason ?? 'output'}`)
    return { text, provider: 'patriotai', model, inputTokens: j.usage?.prompt_tokens, outputTokens: j.usage?.completion_tokens }
  }
  throw new ProviderError(`http_${lastStatus ?? 400}`, lastStatus)
}

/* ---------- Workers AI ---------- */

function workersAiText(r: unknown): { text: string; usage?: { prompt_tokens?: number; completion_tokens?: number } } {
  if (typeof r === 'string') return { text: r }
  if (!r || typeof r !== 'object') return { text: '' }
  const o = r as { response?: unknown; choices?: { message?: { content?: string | null } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } }
  if (typeof o.response === 'string') return { text: o.response, usage: o.usage }
  if (o.response && typeof o.response === 'object') return { text: JSON.stringify(o.response), usage: o.usage }
  const c = o.choices?.[0]?.message?.content
  return { text: typeof c === 'string' ? c : '', usage: o.usage }
}

async function callWorkersAi(env: Env, model: string, req: LlmRequest): Promise<LlmOutput> {
  const ai = env.AI
  if (!ai) throw new ProviderError('not_configured')
  const base = {
    messages: [
      { role: 'system', content: req.system },
      { role: 'user', content: req.user },
    ],
    max_tokens: req.maxOutputTokens,
    temperature: 0.4,
  }
  const run = async (input: unknown): Promise<unknown> => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const timeout = new Promise<never>((_, rej) => {
      timer = setTimeout(() => rej(new ProviderError('timeout')), timeoutOf(env))
    })
    try {
      return await Promise.race([ai.run(model, input), timeout])
    } finally {
      clearTimeout(timer)
    }
  }
  let raw: unknown
  try {
    raw = await run({ ...base, response_format: { type: 'json_schema', json_schema: req.schema } })
  } catch (e) {
    if (e instanceof ProviderError) throw e
    // schema mode unsupported for this model or the model could not satisfy it: retry in plain mode
    try {
      raw = await run(base)
    } catch (e2) {
      if (e2 instanceof ProviderError) throw e2
      throw new ProviderError('workers_ai_error')
    }
  }
  const { text, usage } = workersAiText(raw)
  if (!text.trim()) throw new ProviderError('empty_output')
  return { text, provider: 'workers-ai', model, inputTokens: usage?.prompt_tokens, outputTokens: usage?.completion_tokens }
}

/* ---------- chain ---------- */

export type Accept<T> = (text: string) => { ok: true; data: T } | { ok: false; error: string }

export type ChainResult<T> =
  | { ok: true; data: T; output: LlmOutput; latencyMs: number; failed: FailedAttempt[] }
  | { ok: false; failed: FailedAttempt[]; latencyMs: number }

export interface ChainDeps {
  fetchFn?: typeof fetch
  now?: () => number
  /** The student agreed to free mode; enables consent-gated providers. */
  consent?: boolean
}

/**
 * Runs the chain until one provider returns text that `accept` parses.
 * `failed` carries provider, model and a short reason code only (never bodies or prompts).
 */
export async function callChain<T>(env: Env, req: LlmRequest, accept: Accept<T>, deps: ChainDeps = {}): Promise<ChainResult<T>> {
  const fetchFn = deps.fetchFn ?? ((...a: Parameters<typeof fetch>) => fetch(...a))
  const now = deps.now ?? Date.now
  const started = now()
  const failed: FailedAttempt[] = []
  for (const slot of providerChain(env, deps.consent === true)) {
    if (now() - started > CHAIN_DEADLINE_MS - timeoutOf(env) / 2 && failed.length > 0) {
      failed.push({ provider: slot.provider, model: slot.model, reason: 'skipped_deadline' })
      continue
    }
    try {
      const out =
        slot.provider === 'patriotai'
          ? await callPatriot(env, slot.model, req, fetchFn)
          : slot.provider === 'gemini'
            ? await callGemini(env, slot.model, req, fetchFn)
            : slot.provider === 'groq' || slot.provider === 'openrouter'
              ? await callOpenAiCompat(slot.provider, env, slot.model, req, fetchFn)
              : await callWorkersAi(env, slot.model, req)
      const parsed = accept(out.text)
      if (parsed.ok) return { ok: true, data: parsed.data, output: out, latencyMs: now() - started, failed }
      failed.push({ provider: slot.provider, model: slot.model, reason: `invalid_output: ${parsed.error}`.slice(0, 120) })
    } catch (e) {
      const reason = e instanceof ProviderError ? e.reason : e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError') ? 'timeout' : 'network_error'
      failed.push({ provider: slot.provider, model: slot.model, reason, ...(e instanceof ProviderError && e.retryAfterSeconds ? { retryAfterSeconds: e.retryAfterSeconds } : {}) })
    }
  }
  return { ok: false, failed, latencyMs: now() - started }
}
