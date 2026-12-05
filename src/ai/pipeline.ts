import { computeFindings, type Finding } from '../lib/findings.ts'
import type { AcademicProfile } from '../lib/types.ts'
import { buildAnalyzeRequest, type ContextOptions } from './context.ts'
import { prereqMapFor, resolveProgram } from './knowledge.ts'
import type { AnalyzeRequest, ApiResult, Change, ContextPayload, ProviderMeta, ReviseRequest, ReviseResponse, Strategy, StrategyResponse } from './schema.ts'
import { diffStrategies, issueLines, mergeRevision, toCompact, validateStrategies, type StrategyDiff, type ValidationReport } from './validate.ts'

/**
 * End-to-end flow shared by the browser and scripts/eval-ai.mts:
 *   context -> transport (worker or direct providers) -> schema check (worker) ->
 *   engine validation here -> at most one automatic repair call -> deterministic findings.
 */

export interface Transport {
  analyze(req: AnalyzeRequest): Promise<ApiResult<StrategyResponse>>
  revise(req: ReviseRequest): Promise<ApiResult<ReviseResponse>>
}

/** Transport that talks to the Cloudflare Worker (same origin by default). */
export function httpTransport(baseUrl = '', fetchFn: typeof fetch = (...a) => fetch(...a), timeoutMs = 70_000): Transport {
  async function post<T>(path: string, body: unknown): Promise<ApiResult<T>> {
    try {
      const res = await fetchFn(`${baseUrl}${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      })
      const json = (await res.json().catch(() => null)) as ApiResult<T> | null
      if (json && typeof json === 'object' && 'ok' in json) return json
      return { ok: false, error: `http_${res.status}`, message: `Unexpected response (HTTP ${res.status}).` }
    } catch (e) {
      return { ok: false, error: 'network', message: e instanceof Error ? e.message : 'network error' }
    }
  }
  return {
    analyze: (req) => post<StrategyResponse>('/api/analyze', req),
    revise: (req) => post<ReviseResponse>('/api/revise', req),
  }
}

export interface AnalysisState {
  goal: string
  lang: string | undefined
  /** The exact minimised context that was sent (nothing else leaves the device). */
  context: ContextPayload
  /** AI response with strategies replaced by the code-validated versions (graduation term overwritten). */
  response: StrategyResponse
  validation: ValidationReport
  /** Deterministic findings (no AI). */
  findings: Finding[]
  meta: ProviderMeta
  repaired: boolean
  repairMeta?: ProviderMeta
}

export type AnalysisResult =
  | { ok: true; state: AnalysisState }
  | { ok: false; error: string; message: string; findings: Finding[] }

export interface RunOptions extends ContextOptions {
  turnstileToken?: string
  /** Default true: one automatic repair call when validation finds errors. */
  repair?: boolean
}

function codeFindings(profile: AcademicProfile, lang: 'ko' | 'en' | undefined): Finding[] {
  const program = resolveProgram(profile.student)
  return computeFindings(profile, { prereqs: prereqMapFor(program?.id).map, lang })
}

function applyValidation(response: StrategyResponse, validation: ValidationReport): StrategyResponse {
  return { ...response, strategies: validation.strategies.map((v) => v.strategy) }
}

export async function runAnalysis(profile: AcademicProfile, goal: string, transport: Transport, opts: RunOptions = {}): Promise<AnalysisResult> {
  const lang = opts.lang
  const findings = codeFindings(profile, lang)
  const req = buildAnalyzeRequest(profile, goal, opts)
  const first = await transport.analyze(req)
  if (!first.ok) return { ok: false, error: first.error, message: first.message, findings }

  let validation = validateStrategies(profile, first.data.strategies, { programId: req.context.student.programId })
  let response = applyValidation(first.data, validation)
  let meta = first.meta
  let repaired = false
  let repairMeta: ProviderMeta | undefined

  if (validation.severe.length > 0 && opts.repair !== false) {
    const fix = await transport.revise({
      goal: req.goal,
      lang: req.lang,
      context: req.context,
      current: validation.strategies.map(toCompact),
      request: 'Fix the validation issues listed; change nothing else.',
      mode: 'repair',
      issues: issueLines(validation),
      turnstileToken: opts.turnstileToken,
    })
    if (fix.ok) {
      const merged = mergeRevision(response.strategies, fix.data)
      const v2 = validateStrategies(profile, merged, { programId: req.context.student.programId })
      // keep the repair only when it did not make things worse
      if (v2.severe.length <= validation.severe.length) {
        validation = v2
        response = { ...applyValidation(first.data, v2), recommendation: fix.data.recommendation, nextActions: fix.data.nextActions.length ? fix.data.nextActions : first.data.nextActions, advisorQuestions: fix.data.advisorQuestions.length ? fix.data.advisorQuestions : first.data.advisorQuestions }
        repaired = true
      }
      repairMeta = fix.meta
    }
  }
  return { ok: true, state: { goal: req.goal, lang: req.lang, context: req.context, response, validation, findings, meta, repaired, repairMeta } }
}

export type RevisionResult =
  | { ok: true; state: AnalysisState; changes: Change[]; diffs: StrategyDiff[]; understanding: string }
  | { ok: false; error: string; message: string }

/** Applies a user change request (chat message or an edited plan description) to the current strategies. */
export async function runRevision(profile: AcademicProfile, prev: AnalysisState, request: string, transport: Transport, opts: RunOptions = {}): Promise<RevisionResult> {
  const res = await transport.revise({
    goal: prev.goal,
    lang: prev.lang,
    context: prev.context,
    current: prev.validation.strategies.map(toCompact),
    request: request.slice(0, 1500),
    mode: 'user',
    turnstileToken: opts.turnstileToken,
  })
  if (!res.ok) return { ok: false, error: res.error, message: res.message }
  const merged: Strategy[] = mergeRevision(prev.response.strategies, res.data)
  let validation = validateStrategies(profile, merged, { programId: prev.context.student.programId })
  let meta = res.meta
  let repaired = false
  let data = res.data
  if (validation.severe.length > 0 && opts.repair !== false) {
    const fix = await transport.revise({
      goal: prev.goal,
      lang: prev.lang,
      context: prev.context,
      current: validation.strategies.map(toCompact),
      request: 'Fix the validation issues listed; change nothing else.',
      mode: 'repair',
      issues: issueLines(validation),
      turnstileToken: opts.turnstileToken,
    })
    if (fix.ok) {
      const merged2 = mergeRevision(validation.strategies.map((v) => v.strategy), fix.data)
      const v2 = validateStrategies(profile, merged2, { programId: prev.context.student.programId })
      if (v2.severe.length <= validation.severe.length) {
        validation = v2
        repaired = true
        meta = fix.meta
        data = { ...data, recommendation: fix.data.recommendation }
      }
    }
  }
  const response: StrategyResponse = {
    ...prev.response,
    understanding: data.understanding,
    strategies: validation.strategies.map((v) => v.strategy),
    recommendation: data.recommendation,
    nextActions: data.nextActions.length ? data.nextActions : prev.response.nextActions,
    advisorQuestions: data.advisorQuestions.length ? data.advisorQuestions : prev.response.advisorQuestions,
  }
  const diffs = diffStrategies(prev.validation.strategies, validation.strategies)
  return {
    ok: true,
    changes: data.changes,
    diffs,
    understanding: data.understanding,
    state: { ...prev, response, validation, meta, repaired: prev.repaired || repaired },
  }
}
