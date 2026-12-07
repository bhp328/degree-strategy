/**
 * Opt-in storage (Cloudflare D1).
 *
 *   POST   /api/cases     CaseRequest     -> { ok, id, expiresAt }       only with optIn:true
 *   DELETE /api/cases     { token }       -> { ok, deleted: { cases, feedback } }
 *   POST   /api/feedback  FeedbackRequest -> { ok, id }
 *
 * What is stored: the same minimized, de-identified context the AI receives (course codes, grades,
 * requirements), the goal text, the generated plans and a 1-5 rating; feedback text with coarse context
 * (program code, screen). Every string is scrubbed again here (student IDs, emails, phone numbers). There is
 * no read endpoint: the owner exports rows offline (scripts/export-cases.mts). No IP, name or raw PDF is stored.
 * Rows expire after CASE_RETENTION_DAYS; the student deletes earlier with the browser-held token.
 */
import { scrubText } from '../src/lib/deidentify.ts'
import { CaseRequestSchema, DeleteRequestSchema, FEEDBACK_MAX_CHARS, FeedbackRequestSchema } from '../src/ai/storeSchema.ts'
import type { D1Like, Env } from './env.ts'
import { HttpError } from './guard.ts'

export const MAX_CASE_BYTES = 64 * 1024
export const MAX_FEEDBACK_BYTES = 6 * 1024
export const MAX_DELETE_BYTES = 3 * 1024
export const DEFAULT_RETENTION_DAYS = 365
export const DEFAULT_STORE_DAILY_CAP = 500
const DAY_MS = 86_400_000

export function retentionDays(env: Env): number {
  const n = Math.floor(Number(env.CASE_RETENTION_DAYS))
  return Number.isFinite(n) && n >= 1 && n <= 1095 ? n : DEFAULT_RETENTION_DAYS
}

function storeDailyCap(env: Env): number {
  const n = Math.floor(Number(env.STORE_DAILY_CAP))
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_STORE_DAILY_CAP
}

export async function sha256Hex(s: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('')
}

/** scrubText on every string in a JSON value (student IDs, emails, phone numbers become [id]/[email]/[phone]). */
export function deepScrub<T>(value: T): T {
  if (typeof value === 'string') return scrubText(value) as T
  if (Array.isArray(value)) return value.map(deepScrub) as T
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, deepScrub(v)])) as T
  return value
}

function db(env: Env): D1Like {
  if (!env.DB) throw new HttpError(503, 'storage_unavailable', 'Saving is not available on this server.')
  return env.DB
}

function invalid(issues: { path: PropertyKey[]; message: string }[]): HttpError {
  const first = issues[0]
  return new HttpError(400, 'invalid_request', `Invalid request: ${first?.path.join('.') ?? ''} ${first?.message ?? ''}`.trim())
}

/** Deletes expired rows. Called on every write and by the daily cron. */
export async function purgeExpired(env: Env, now = Date.now()): Promise<number> {
  if (!env.DB) return 0
  let n = 0
  for (const table of ['cases', 'feedback']) {
    const r = await env.DB.prepare(`DELETE FROM ${table} WHERE expires_at <= ?`).bind(now).run()
    n += r.meta?.changes ?? 0
  }
  return n
}

async function underDailyCap(d: D1Like, table: 'cases' | 'feedback', env: Env, now: number): Promise<void> {
  const row = await d.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE created_at > ?`).bind(now - DAY_MS).first<{ n: number }>()
  if ((row?.n ?? 0) >= storeDailyCap(env)) throw new HttpError(429, 'store_daily_cap', 'Saving is paused for today. Please try again tomorrow.')
}

export async function saveCase(raw: unknown, env: Env, now = Date.now()): Promise<Response> {
  if (!raw || typeof raw !== 'object' || (raw as { optIn?: unknown }).optIn !== true) {
    throw new HttpError(403, 'opt_in_required', 'A case is stored only when the student ticks the separate opt-in box.')
  }
  const parsed = CaseRequestSchema.safeParse(raw)
  if (!parsed.success) throw invalid(parsed.error.issues)
  const d = db(env)
  await purgeExpired(env, now)
  await underDailyCap(d, 'cases', env, now)
  const c = parsed.data
  const id = crypto.randomUUID()
  const expiresAt = now + retentionDays(env) * DAY_MS
  const context = deepScrub(c.context)
  const strategies = deepScrub(c.strategies)
  await d
    .prepare('INSERT INTO cases (id, token_hash, created_at, expires_at, app_version, lang, program_id, goal, context, strategies, rating) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, await sha256Hex(c.token), now, expiresAt, c.appVersion, c.lang ?? null, context.student.programId ?? null, scrubText(c.goal), JSON.stringify(context), JSON.stringify(strategies), c.rating ?? null)
    .run()
  return Response.json({ ok: true, id, expiresAt }, { headers: { 'cache-control': 'no-store' } })
}

export async function saveFeedback(raw: unknown, env: Env, now = Date.now()): Promise<Response> {
  const parsed = FeedbackRequestSchema.safeParse(raw)
  if (!parsed.success) throw invalid(parsed.error.issues)
  const d = db(env)
  await purgeExpired(env, now)
  await underDailyCap(d, 'feedback', env, now)
  const f = parsed.data
  const id = crypto.randomUUID()
  const tokenHash = f.token ? await sha256Hex(f.token) : null
  // A case link is kept only if that case exists and belongs to the same token (opt-in was on).
  let caseId: string | null = null
  if (f.caseId && tokenHash) {
    const row = await d.prepare('SELECT id FROM cases WHERE id = ? AND token_hash = ?').bind(f.caseId, tokenHash).first<{ id: string }>()
    caseId = row?.id ?? null
  }
  await d
    .prepare('INSERT INTO feedback (id, token_hash, created_at, expires_at, app_version, rating, category, text, major, step, case_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, tokenHash, now, now + retentionDays(env) * DAY_MS, f.appVersion, f.rating ?? null, f.category ?? null, scrubText(f.text).trim().slice(0, FEEDBACK_MAX_CHARS), f.major ?? null, f.step ?? null, caseId)
    .run()
  return Response.json({ ok: true, id }, { headers: { 'cache-control': 'no-store' } })
}

export async function deleteByToken(raw: unknown, env: Env): Promise<Response> {
  const parsed = DeleteRequestSchema.safeParse(raw)
  if (!parsed.success) throw invalid(parsed.error.issues)
  const d = db(env)
  const h = await sha256Hex(parsed.data.token)
  const cases = (await d.prepare('DELETE FROM cases WHERE token_hash = ?').bind(h).run()).meta?.changes ?? 0
  const feedback = (await d.prepare('DELETE FROM feedback WHERE token_hash = ?').bind(h).run()).meta?.changes ?? 0
  return Response.json({ ok: true, deleted: { cases, feedback } }, { headers: { 'cache-control': 'no-store' } })
}
