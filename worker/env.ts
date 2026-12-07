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

/** The slice of Cloudflare D1 the storage endpoints use. */
export interface D1ResultLike<T = Record<string, unknown>> {
  results?: T[]
  meta?: { changes?: number }
}
export interface D1StatementLike {
  bind(...values: unknown[]): D1StatementLike
  run(): Promise<D1ResultLike>
  first<T = Record<string, unknown>>(): Promise<T | null>
  all<T = Record<string, unknown>>(): Promise<D1ResultLike<T>>
}
export interface D1Like {
  prepare(sql: string): D1StatementLike
}

export interface Env {
  /* bindings (wrangler.jsonc) */
  ASSETS?: AssetsBinding
  AI?: AiBinding
  RATE_LIMITER?: RateLimitBinding
  DAILY_CAP?: DurableObjectNamespaceLike
  /** D1: opt-in cases and feedback (migrations/). Absent = storage endpoints answer 503. */
  DB?: D1Like

  /* secrets: wrangler secret put ... / .dev.vars locally. Never printed or logged. */
  GEMINI_API_KEY?: string
  GROQ_API_KEY?: string
  TURNSTILE_SECRET?: string
  PATRIOTAI_ENDPOINT?: string
  PATRIOTAI_API_KEY?: string
  OPENROUTER_API_KEY?: string

  /* plain vars (wrangler.jsonc "vars") */
  /** Comma list from: patriotai, gemini, groq, openrouter, workers-ai. Unconfigured providers are skipped. */
  PROVIDER_ORDER?: string
  /** "1" = production must have TURNSTILE_SECRET; without it AI requests are refused (fail closed). */
  TURNSTILE_REQUIRED?: string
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
  /** Days before a stored case or feedback row is deleted automatically (default 365, 1..1095). */
  CASE_RETENTION_DAYS?: string
  /** Max new rows per table per rolling 24 h across all users (default 500); protects the free D1 quota. */
  STORE_DAILY_CAP?: string
  /** Test hook: override the Gemini REST base URL. */
  GEMINI_API_BASE?: string
}
