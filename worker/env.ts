/**
 * Minimal structural types for the Cloudflare bindings we use, so the worker type-checks
 * and unit-tests under plain Node types (no @cloudflare/workers-types needed).
 */
export interface RateLimitBinding {
  limit(opts: { key: string }): Promise<{ success: boolean }>
}
export interface AiBinding {
  run(model: string, input: unknown, options?: unknown): Promise<unknown>
}
export interface AssetsBinding {
  fetch(request: Request): Promise<Response>
}
export interface DurableObjectStubLike {
  fetch(input: string | Request, init?: RequestInit): Promise<Response>
}
export interface DurableObjectNamespaceLike {
  idFromName(name: string): unknown
  get(id: unknown): DurableObjectStubLike
}

export interface Env {
  /* bindings (wrangler.jsonc) */
  ASSETS?: AssetsBinding
  AI?: AiBinding
  RATE_LIMITER?: RateLimitBinding
  DAILY_CAP?: DurableObjectNamespaceLike

  /* secrets: wrangler secret put ... / .dev.vars locally. Never printed or logged. */
  GEMINI_API_KEY?: string
  GROQ_API_KEY?: string
  TURNSTILE_SECRET?: string

  /* plain vars (wrangler.jsonc "vars") */
  /** Comma list from: gemini, workers-ai, groq. Unconfigured providers are skipped. */
  PROVIDER_ORDER?: string
  /** 'paid' when GEMINI_API_KEY belongs to a billed project (no training). Anything else = free tier: Gemini then needs the student's consent. */
  GEMINI_TIER?: string
  /** Comma list of Gemini models tried in order (same key, separate quotas). */
  GEMINI_MODEL?: string
  GEMINI_THINKING_LEVEL?: string
  GROQ_MODEL?: string
  WORKERS_AI_MODEL?: string
  MAX_OUTPUT_TOKENS?: string
  /** Per-attempt provider timeout in ms (default 25000). */
  PROVIDER_TIMEOUT_MS?: string
  /** Max AI calls per UTC day across all users (default 400). */
  DAILY_CALL_CAP?: string
  /** Per-IP calls per minute and per endpoint for the in-memory limiter (default 10). */
  RATE_LIMIT_PER_MIN?: string
  /** Per-IP AI budget per UTC day in units (analyze 4, revise 2, repair 1; default 32 = 8 analyses). */
  USER_DAILY_UNITS?: string
  /** Test hook: override the Gemini REST base URL. */
  GEMINI_API_BASE?: string
}
