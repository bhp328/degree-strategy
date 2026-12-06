import { computeFindings, type Finding } from '../lib/findings.ts'
import type { AcademicProfile } from '../lib/types.ts'
import { buildAnalyzeRequest, type ContextOptions } from './context.ts'
import { prereqMapFor, resolveProgram } from './knowledge.ts'
import type { AnalyzeRequest, ApiResult, Change, ContextPayload, ProviderMeta, ReviseRequest, ReviseResponse, Strategy, StrategyResponse } from './schema.ts'
import { campusFixes, diffStrategies, mergeRevision, studentCampusOf, toCompact, validateStrategies, type StrategyDiff, type ValidatedStrategy, type ValidateContext, type ValidationReport } from './validate.ts'
import { cleanModelConstraints, mergeConstraints, parseGoalConstraints, type GoalConstraints } from './constraints.ts'
import { buildRepairRequest, strategyScore } from './repair.ts'
import { compareTerms } from '../lib/terms.ts'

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
  /** Constraints enforced by code: goal parse merged with what the model echoed. */
  constraints: GoalConstraints
  /** Deterministic findings (no AI). */
  findings: Finding[]
  meta: ProviderMeta
  repaired: boolean
  /** Number of repair calls made (0 when the first answer was clean). */
  repairRounds: number
  repairMeta?: ProviderMeta
}

export type AnalysisResult =
  | { ok: true; state: AnalysisState }
  | { ok: false; error: string; message: string; findings: Finding[] }

export interface RunOptions extends ContextOptions {
  turnstileToken?: string
  /** Default true: automatic repair calls when validation finds severe issues. */
  repair?: boolean
  /** Default 2. */
  maxRepairRounds?: number
  /** No new repair round starts after this much time since the run began. Default 90 s. */
  repairBudgetMs?: number
  /** Called right before each model call ("analyze" first, then "repair"). */
  onCall?: (kind: 'analyze' | 'repair') => void
  now?: () => number
}

function codeFindings(profile: AcademicProfile, lang: 'ko' | 'en' | undefined): Finding[] {
  const program = resolveProgram(profile.student)
  return computeFindings(profile, { prereqs: prereqMapFor(program?.id).map, lang })
}

function applyValidation(response: StrategyResponse, validation: ValidationReport): StrategyResponse {
  return { ...response, strategies: validation.strategies.map((v) => v.strategy) }
}

const STOP_ERRORS = /rate.?limit|quota|429|daily|abort/i

export interface RepairInput {
  profile: AcademicProfile
  goal: string
  lang: string | undefined
  context: ContextPayload
  constraints: GoalConstraints
  validation: ValidationReport
  validateCtx: ValidateContext
  transport: Transport
  turnstileToken?: string
  maxRounds: number
  budgetMs: number
  startedAt: number
  now: () => number
  onCall?: (kind: 'analyze' | 'repair') => void
}
export interface RepairOutcome {
  validation: ValidationReport
  rounds: number
  accepted: boolean
  meta?: ProviderMeta
  recommendation?: StrategyResponse['recommendation']
  nextActions?: string[]
  advisorQuestions?: string[]
}

/**
 * Up to `maxRounds` prescriptive repair calls. Every round recomputes the plan of action from the current
 * validation (code decides which terms to add, campus, credits). A changed strategy replaces the old one only
 * when its score (credit gaps + hard errors) is lower; new strategies are added as they come.
 * Stops on provider throttling, after two rounds without progress, or when the time budget is spent.
 */
export async function repairLoop(inp: RepairInput): Promise<RepairOutcome> {
  let validation = inp.validation
  let rounds = 0
  let accepted = false
  let meta: ProviderMeta | undefined
  let rec: StrategyResponse['recommendation'] | undefined
  let nextActions: string[] | undefined
  let advisorQuestions: string[] | undefined
  let stalls = 0
  for (let round = 1; round <= inp.maxRounds && validation.severe.length > 0; round++) {
    if (round > 1 && inp.now() - inp.startedAt > inp.budgetMs) break
    const rr = buildRepairRequest(inp.profile, validation, inp.constraints, { studentCampus: inp.validateCtx.studentCampus })
    if (!rr) break
    const target = new Set(rr.targetIds)
    const current = validation.strategies.filter((v) => target.has(v.strategy.id)).map(toCompact)
    inp.onCall?.('repair')
    rounds++
    const fix = await inp.transport.revise({
      goal: inp.goal,
      lang: inp.lang,
      context: inp.context,
      current: current.length > 0 ? current : validation.strategies.slice(0, 1).map(toCompact),
      request: rr.request,
      mode: 'repair',
      issues: rr.issues,
      turnstileToken: inp.turnstileToken,
    })
    if (!fix.ok) {
      if (STOP_ERRORS.test(fix.error) || STOP_ERRORS.test(fix.message)) break
      if (++stalls >= 2) break
      continue
    }
    const changed = new Map(fix.data.strategies.map((s) => [s.id, s]))
    const old = new Map(validation.strategies.map((v) => [v.strategy.id, v]))
    const trial = validateStrategies(inp.profile, mergeRevision(validation.strategies.map((v) => v.strategy), fix.data), inp.validateCtx)
    const next: Strategy[] = []
    let improved = false
    for (const nv of trial.strategies) {
      const id = nv.strategy.id
      const ov = old.get(id)
      if (!ov) {
        next.push(nv.strategy) // a brand-new strategy (add-one repair)
        improved = true
      } else if (changed.has(id) && strategyScore(nv) < strategyScore(ov)) {
        next.push(nv.strategy)
        improved = true
      } else next.push(ov.strategy)
    }
    meta = fix.meta
    if (improved) {
      validation = validateStrategies(inp.profile, next, inp.validateCtx)
      accepted = true
      stalls = 0
      rec = fix.data.recommendation
      if (fix.data.nextActions.length) nextActions = fix.data.nextActions
      if (fix.data.advisorQuestions.length) advisorQuestions = fix.data.advisorQuestions
    } else if (++stalls >= 2) break
  }
  return { validation, rounds, accepted, meta, recommendation: rec, nextActions, advisorQuestions }
}

const FORCED_NOTE = {
  ko: (terms: string, campus: string) => `요청한 대로 ${terms}를 ${campus} 캠퍼스로 표시했어요. 이동 조건과 개설 여부는 확인이 필요해요.`,
  en: (terms: string, campus: string) => `Marked ${terms} as ${campus} per your request. Eligibility and offerings need confirmation.`,
}

/** Last resort: the model kept ignoring a campus rule, so code applies the label and says so in the strategy's risks. */
export function forceCampusRules(report: ValidationReport, constraints: GoalConstraints, lang: string | undefined): Strategy[] {
  const ko = !lang || lang.startsWith('ko')
  return report.strategies.map((v) => {
    const fixes = campusFixes(v.strategy, v.computed.graduationTerm, constraints)
    if (fixes.size === 0) return v.strategy
    const terms = [...fixes.keys()].sort(compareTerms)
    const campus = fixes.get(terms[0] ?? '') ?? 'Fairfax'
    const note = (ko ? FORCED_NOTE.ko : FORCED_NOTE.en)(terms.join(', '), campus)
    return {
      ...v.strategy,
      semesters: v.strategy.semesters.map((m) => (fixes.has(m.term) ? { ...m, campus: fixes.get(m.term) ?? m.campus } : m)),
      risks: [...v.strategy.risks, { text: note, basis: 'confirm' as const }],
    }
  })
}

function bestId(report: ValidationReport): string | undefined {
  const hasErr = (v: ValidatedStrategy) => Number(v.issues.some((i) => i.severity === 'error'))
  return [...report.strategies].sort((a, b) => hasErr(a) - hasErr(b) || strategyScore(a) - strategyScore(b))[0]?.strategy.id
}

export async function runAnalysis(profile: AcademicProfile, goal: string, transport: Transport, opts: RunOptions = {}): Promise<AnalysisResult> {
  const now = opts.now ?? Date.now
  const startedAt = now()
  const lang = opts.lang
  const findings = codeFindings(profile, lang)
  const req = buildAnalyzeRequest(profile, goal, opts)
  opts.onCall?.('analyze')
  const first = await transport.analyze(req)
  if (!first.ok) return { ok: false, error: first.error, message: first.message, findings }

  const constraints = mergeConstraints(parseGoalConstraints(req.goal), cleanModelConstraints(first.data.constraints))
  const validateCtx: ValidateContext = {
    programId: req.context.student.programId,
    earliestTerm: req.context.standing.nextTerm,
    constraints,
    studentCampus: studentCampusOf(profile),
  }
  let validation = validateStrategies(profile, first.data.strategies, validateCtx)
  let response = applyValidation(first.data, validation)
  let repairRounds = 0
  let repairMeta: ProviderMeta | undefined
  let repaired = false

  if (validation.severe.length > 0 && opts.repair !== false) {
    const out = await repairLoop({
      profile, goal: req.goal, lang: req.lang, context: req.context, constraints, validation, validateCtx, transport,
      turnstileToken: opts.turnstileToken, maxRounds: opts.maxRepairRounds ?? 2, budgetMs: opts.repairBudgetMs ?? 90_000, startedAt, now, onCall: opts.onCall,
    })
    validation = out.validation
    repairRounds = out.rounds
    repairMeta = out.meta
    repaired = out.accepted
    response = {
      ...applyValidation(first.data, validation),
      recommendation: out.recommendation ?? first.data.recommendation,
      nextActions: out.nextActions ?? first.data.nextActions,
      advisorQuestions: out.advisorQuestions ?? first.data.advisorQuestions,
    }
  }

  // code guarantee for explicit campus requests the model still got wrong
  const forced = forceCampusRules(validation, constraints, req.lang)
  if (forced.some((s, i) => s !== validation.strategies[i]?.strategy)) {
    validation = validateStrategies(profile, forced, validateCtx)
    response = applyValidation(response, validation)
  }
  if (!validation.strategies.some((v) => v.strategy.id === response.recommendation.strategyId)) {
    response = { ...response, recommendation: { strategyId: bestId(validation) ?? response.recommendation.strategyId, why: '' } }
  }
  return { ok: true, state: { goal: req.goal, lang: req.lang, context: req.context, response, validation, constraints, findings, meta: first.meta, repaired, repairRounds, repairMeta } }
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
  const now = opts.now ?? Date.now
  const startedAt = now()
  const merged: Strategy[] = mergeRevision(prev.response.strategies, res.data)
  // a user edit does not have to restore the number of strategies
  const validateCtx: ValidateContext = { programId: prev.context.student.programId, earliestTerm: prev.context.standing.nextTerm, constraints: prev.constraints, studentCampus: studentCampusOf(profile), minStrategies: 1 }
  let validation = validateStrategies(profile, merged, validateCtx)
  let meta = res.meta
  let repaired = false
  let data = res.data
  if (validation.severe.length > 0 && opts.repair !== false) {
    const out = await repairLoop({
      profile, goal: prev.goal, lang: prev.lang, context: prev.context, constraints: prev.constraints, validation, validateCtx, transport,
      turnstileToken: opts.turnstileToken, maxRounds: opts.maxRepairRounds ?? 2, budgetMs: opts.repairBudgetMs ?? 90_000, startedAt, now, onCall: opts.onCall,
    })
    if (out.accepted) {
      validation = out.validation
      repaired = true
      meta = out.meta ?? meta
      if (out.recommendation) data = { ...data, recommendation: out.recommendation }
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
