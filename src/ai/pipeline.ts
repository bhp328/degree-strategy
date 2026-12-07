import { computeFindings, type Finding } from '../lib/findings.ts'
import type { AcademicProfile } from '../lib/types.ts'
import { buildAnalyzeRequest, type ContextOptions } from './context.ts'
import { prereqMapFor, resolveProgram } from './knowledge.ts'
import type { AdviseRequest, AdviseResponse, AnalyzeRequest, ApiResult, Change, ContextPayload, ProviderMeta, ReviseRequest, ReviseResponse, Strategy, StrategyResponse } from './schema.ts'
import { campusFixes, diffStrategies, mergeRevision, studentCampusOf, toCompact, validateStrategies, type StrategyDiff, type ValidatedStrategy, type ValidateContext, type ValidationReport } from './validate.ts'
import { cleanModelConstraints, mergeConstraints, parseGoalConstraints, type GoalConstraints } from './constraints.ts'
import { affectedTerms, buildDifferentiateRequest, buildRepairRequest, repairTargets, strategyScore } from './repair.ts'
import { nearDuplicate } from './compare.ts'
import { compareTerms, normalizeTerm } from '../lib/terms.ts'
import { addLastTermNotes, addMilitaryAssumption, addNextTermLeaveNote } from './annotate.ts'
import { foreignParts, isForeignText, koreanFallback, wantsKorean } from './language.ts'
import { verifyAiText, type DroppedItem } from './verify.ts'
import { completeStrategies, type CompletionReport } from './complete.ts'

/**
 * End-to-end flow shared by the browser and scripts/eval-ai.mts:
 *   context -> transport (worker or direct providers) -> schema check (worker) ->
 *   engine validation here -> at most one automatic repair call -> deterministic findings.
 */

export interface Transport {
  analyze(req: AnalyzeRequest): Promise<ApiResult<StrategyResponse>>
  revise(req: ReviseRequest): Promise<ApiResult<ReviseResponse>>
  /** v2 (code plans, AI advises). Optional so older test transports still type-check. */
  advise?(req: AdviseRequest): Promise<ApiResult<AdviseResponse>>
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
    advise: (req) => post<AdviseResponse>('/api/advise', req),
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
  /** What code changed in the AI's wording: dropped claims, lowered bases, language fallback. */
  verification: Verification
}

export interface Verification {
  /** AI claims removed because the student's own data contradicts them (or they are about courses outside the plan). */
  dropped: DroppedItem[]
  /** Claims whose basis was lowered (an "official" claim without a citation, an unverifiable prerequisite claim). */
  downgraded: number
  /** Strategy ids relabelled by code because the model kept answering in English to a Korean goal. */
  languageFallback: string[]
  /** True when one translation call fixed English strategy text. */
  translated: boolean
  /** AI findings that are still not in the student's language (not translated). */
  foreignFindings: number
  /** What the deterministic completion changed per strategy (moved courses, slots and terms added by code). */
  completion: CompletionReport[]
}

export const emptyVerification = (): Verification => ({ dropped: [], downgraded: 0, languageFallback: [], translated: false, foreignFindings: 0, completion: [] })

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
  /** Pause used when a provider throttles without saying how long to wait (default: real timers). */
  sleep?: (ms: number) => Promise<void>
}

export function codeFindings(profile: AcademicProfile, lang: 'ko' | 'en' | undefined): Finding[] {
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
  /** Default true. False for a revision of a single strategy, which must not grow a second one. */
  allowNew?: boolean
  budgetMs: number
  startedAt: number
  now: () => number
  sleep?: (ms: number) => Promise<void>
  onCall?: (kind: 'analyze' | 'repair') => void
}
export interface RepairOutcome {
  validation: ValidationReport
  rounds: number
  accepted: boolean
  meta?: ProviderMeta
  /** The provider throttled a repair call, so no further model call should be made. */
  throttled?: boolean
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
  let throttled = false
  let retriedUnknownWait = false
  const tried = new Set<string>()
  const sleep = inp.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  for (let round = 1; round <= inp.maxRounds && validation.severe.length > 0; round++) {
    if (round > 1 && inp.now() - inp.startedAt > inp.budgetMs) break
    // one strategy per call keeps the prompt and the answer small (free providers throttle by tokens)
    const id = repairTargets(validation, inp.allowNew !== false).find((x) => !tried.has(x))
    if (!id) break
    const rr = buildRepairRequest(inp.profile, validation, inp.constraints, { studentCampus: inp.validateCtx.studentCampus, only: id, allowNew: inp.allowNew })
    if (!rr) break
    const existing = validation.strategies.find((v) => v.strategy.id === id)
    const keep = existing ? affectedTerms(existing) : null
    const compact = existing ? toCompact(existing) : validation.strategies.slice(0, 1).map(toCompact)[0]
    if (!compact) break
    const current = keep ? [{ ...compact, semesters: compact.semesters.filter((m) => keep.has(m.term)) }] : [compact]
    inp.onCall?.('repair')
    rounds++
    const fix = await inp.transport.revise({
      goal: inp.goal,
      lang: inp.lang,
      context: inp.context,
      current,
      request: rr.request,
      mode: 'repair',
      issues: rr.issues,
      maxTokens: existing ? 3000 : 4500,
      turnstileToken: inp.turnstileToken,
    })
    if (!fix.ok) {
      if (STOP_ERRORS.test(fix.error) || STOP_ERRORS.test(fix.message)) {
        const wait = retryAfterOf(fix)
        if (wait > 30 || retriedUnknownWait || wait > 0) {
          throttled = true // a long (or already retried) wait: finish with the deterministic completion instead
          break
        }
        retriedUnknownWait = true // Retry-After unknown: one short pause, then the same call again
        await sleep(2500)
        rounds--
        round--
        continue
      }
      if (++stalls >= 2) break
      continue
    }
    const old = new Map(validation.strategies.map((v) => [v.strategy.id, v]))
    const returned = fix.data.strategies.map((s) => {
      const o = old.get(s.id)
      return o ? mergePartial(o.strategy, s) : s
    })
    const changed = new Map(returned.map((s) => [s.id, s]))
    const trial = validateStrategies(inp.profile, mergeRevision(validation.strategies.map((v) => v.strategy), { strategies: returned }), inp.validateCtx)
    const next: Strategy[] = []
    let improved = false
    for (const nv of trial.strategies) {
      const sid = nv.strategy.id
      const ov = old.get(sid)
      if (!ov) {
        next.push(nv.strategy) // a brand-new strategy (add-one repair)
        improved = true
      } else if (changed.has(sid) && strategyScore(nv) < strategyScore(ov)) {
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
    } else {
      tried.add(id)
      if (++stalls >= 2) break
    }
  }
  return { validation, rounds, accepted, meta, throttled, recommendation: rec, nextActions, advisorQuestions }
}

/** Seconds the provider asked us to wait (0 = unknown). */
function retryAfterOf(r: { retryAfterSeconds?: number; failed?: ProviderMeta['failed'] }): number {
  const fromFailed = (r.failed ?? []).map((a) => (a as { retryAfterSeconds?: number }).retryAfterSeconds ?? 0)
  return Math.max(r.retryAfterSeconds ?? 0, ...fromFailed)
}

/** A repair may return only the semesters it changed: they replace the same terms, everything else stays. */
export function mergePartial(old: Strategy, ns: Strategy): Strategy {
  const key = (t: string): string => normalizeTerm(t) || t
  const byTerm = new Map(old.semesters.map((m) => [key(m.term), m]))
  for (const m of ns.semesters) byTerm.set(key(m.term), m)
  return {
    ...old,
    ...ns,
    name: ns.name || old.name,
    thesis: ns.thesis || old.thesis,
    pros: ns.pros.length ? ns.pros : old.pros,
    cons: ns.cons.length ? ns.cons : old.cons,
    risks: ns.risks.length ? ns.risks : old.risks,
    semesters: [...byTerm.values()].sort((a, b) => compareTerms(a.term, b.term)),
  }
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


interface LanguagePassInput {
  validation: ValidationReport
  goal: string
  lang: string | undefined
  context: ContextPayload
  transport: Transport
  /** Allow one translation call (false after a provider throttle or in a revision). */
  mayCall: boolean
  turnstileToken?: string
  onCall?: (kind: 'analyze' | 'repair') => void
}

/**
 * Korean goal but English strategy text: one translation call (text fields only, plans are never touched),
 * then a deterministic Korean relabel for anything that is still English.
 */
export async function languagePass(inp: LanguagePassInput): Promise<{ strategies: Strategy[]; fallbackIds: string[]; translated: boolean }> {
  let strategies = inp.validation.strategies.map((v) => v.strategy)
  const bad = () => strategies.filter((s) => foreignParts(s).length > 0)
  let translated = false
  if (bad().length > 0 && inp.mayCall) {
    const targets = bad()
    const byId = new Map(inp.validation.strategies.map((v) => [v.strategy.id, v]))
    inp.onCall?.('repair')
    const fix = await inp.transport.revise({
      goal: inp.goal,
      lang: inp.lang,
      context: inp.context,
      current: targets.map((s) => toCompact(byId.get(s.id)!)),
      request: `Rewrite ONLY the text of ${targets.map((s) => s.id).join(', ')} in Korean. Keep ids, semesters and courses exactly as they are.`,
      mode: 'repair',
      maxTokens: 2500,
      issues: targets.map((s) => `[${s.id}] ACTION write name, thesis, every pros/cons/risks text in Korean (course codes and term names stay as they are). Do not change semesters or courses.`),
      turnstileToken: inp.turnstileToken,
    })
    if (fix.ok) {
      const next = new Map(fix.data.strategies.map((s) => [s.id, s]))
      strategies = strategies.map((old) => {
        const n = next.get(old.id)
        if (!n) return old
        // only the prose is taken over; the plan stays the code-validated one
        const cand = { ...old, name: n.name || old.name, thesis: n.thesis || old.thesis, pros: n.pros, cons: n.cons, risks: n.risks }
        const better = foreignParts(cand).length < foreignParts(old).length
        if (better) translated = true
        return better ? cand : old
      })
    }
  }
  const fallbackIds: string[] = []
  strategies = strategies.map((s) => {
    if (foreignParts(s).length === 0) return s
    fallbackIds.push(s.id)
    const v = inp.validation.strategies.find((x) => x.strategy.id === s.id)
    return koreanFallback(s, v?.computed.graduationTerm ?? null)
  })
  return { strategies, fallbackIds, translated }
}

export interface DifferentiateInput {
  profile: AcademicProfile
  goal: string
  lang: string | undefined
  context: ContextPayload
  constraints: GoalConstraints
  validation: ValidationReport
  validateCtx: ValidateContext
  transport: Transport
  /** Re-runs the deterministic completion on a candidate set, so a new plan is judged in its finished form. */
  finish: (strategies: Strategy[]) => Strategy[]
  turnstileToken?: string
  onCall?: (kind: 'analyze' | 'repair') => void
}

/**
 * One repair attempt when two strategies have the same term structure: the later one is rebuilt as a different
 * trade-off (fast with summers, or light without). It is only taken when it is no worse and no longer a twin.
 */
export async function differentiate(inp: DifferentiateInput): Promise<{ validation: ValidationReport; changed: boolean; meta?: ProviderMeta; throttled: boolean }> {
  const v = inp.validation
  const dup = v.strategies.find((x) => x.issues.some((i) => i.kind === 'near_duplicate_strategy'))
  const twin = dup ? v.strategies.find((x) => x !== dup && v.strategies.indexOf(x) < v.strategies.indexOf(dup) && nearDuplicate(x.strategy, dup.strategy, x.computed.graduationTerm, dup.computed.graduationTerm)) : undefined
  if (!dup || !twin) return { validation: v, changed: false, throttled: false }
  const rr = buildDifferentiateRequest(v, inp.constraints, dup.strategy.id, twin.strategy.id)
  if (!rr) return { validation: v, changed: false, throttled: false }
  inp.onCall?.('repair')
  const fix = await inp.transport.revise({
    goal: inp.goal,
    lang: inp.lang,
    context: inp.context,
    current: [toCompact(dup)],
    request: rr.request,
    mode: 'repair',
    issues: rr.issues,
    maxTokens: 4500,
    turnstileToken: inp.turnstileToken,
  })
  if (!fix.ok) return { validation: v, changed: false, throttled: STOP_ERRORS.test(fix.error) || STOP_ERRORS.test(fix.message) }
  const id = dup.strategy.id
  const only = fix.data.strategies.length === 1 ? fix.data.strategies[0] : undefined
  const cand = fix.data.strategies.find((x) => x.id === id) ?? (only ? { ...only, id } : undefined)
  if (!cand) return { validation: v, changed: false, throttled: false }
  const finished = inp.finish(v.strategies.map((x) => (x.strategy.id === id ? cand : x.strategy)))
  const trial = validateStrategies(inp.profile, finished, inp.validateCtx)
  const nv = trial.strategies.find((x) => x.strategy.id === id)
  const better = !!nv && !nv.issues.some((i) => i.kind === 'near_duplicate_strategy') && strategyScore(nv) <= strategyScore(dup) && trial.severe.length <= v.severe.length
  return better ? { validation: trial, changed: true, meta: fix.meta, throttled: false } : { validation: v, changed: false, meta: fix.meta, throttled: false }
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

  const ko = wantsKorean(req.goal, req.lang)
  const constraints = mergeConstraints(parseGoalConstraints(req.goal, { asOf: req.context.asOf, nextTerm: req.context.standing.nextTerm, currentTerm: req.context.standing.currentTerm ?? undefined, militaryTerms: opts.militaryTerms }), cleanModelConstraints(first.data.constraints))
  const validateCtx: ValidateContext = {
    programId: req.context.student.programId,
    earliestTerm: req.context.standing.nextTerm,
    constraints,
    studentCampus: studentCampusOf(profile),
    lang: ko ? 'ko' : 'en',
  }
  let validation = validateStrategies(profile, first.data.strategies, validateCtx)
  let response = applyValidation(first.data, validation)
  let repairRounds = 0
  let repairMeta: ProviderMeta | undefined
  let repaired = false
  let throttled = false

  if (validation.severe.length > 0 && opts.repair !== false) {
    const out = await repairLoop({
      profile, goal: req.goal, lang: req.lang, context: req.context, constraints, validation, validateCtx, transport,
      turnstileToken: opts.turnstileToken, maxRounds: opts.maxRepairRounds ?? 2, budgetMs: opts.repairBudgetMs ?? 90_000, startedAt, now, sleep: opts.sleep, onCall: opts.onCall,
    })
    validation = out.validation
    repairRounds = out.rounds
    repairMeta = out.meta
    repaired = out.accepted
    throttled = out.throttled === true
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
  const verification = emptyVerification()
  // the plan reaches 120/45 whether or not a repair call worked: code moves overloads and fills what is missing
  const prereqMap = validateCtx.prereqs ?? prereqMapFor(req.context.student.programId).map
  const finish = (list: Strategy[]): Strategy[] => completeStrategies(list, { profile, constraints, prereqs: prereqMap, studentCampus: validateCtx.studentCampus ?? null, lang: ko ? 'ko' : 'en' }).strategies
  const done = completeStrategies(validation.strategies.map((v) => v.strategy), { profile, constraints, prereqs: prereqMap, studentCampus: validateCtx.studentCampus ?? null, lang: ko ? 'ko' : 'en' })
  verification.completion = done.reports
  validation = validateStrategies(profile, done.strategies, validateCtx)
  // two strategies that share a term structure: one attempt to turn the later one into a different trade-off
  if (opts.repair !== false && !throttled && now() - startedAt <= (opts.repairBudgetMs ?? 90_000)) {
    const diff = await differentiate({ profile, goal: req.goal, lang: req.lang, context: req.context, constraints, validation, validateCtx, transport, finish, turnstileToken: opts.turnstileToken, onCall: opts.onCall })
    validation = diff.validation
    throttled = throttled || diff.throttled
    if (diff.changed) {
      repaired = true
      repairRounds++
      repairMeta = diff.meta ?? repairMeta
    }
  }
  response = applyValidation(response, validation)
  // Korean goal, English text: translate once (or relabel by code)
  if (ko) {
    const lp = await languagePass({ validation, goal: req.goal, lang: req.lang, context: req.context, transport, mayCall: !throttled && opts.repair !== false, turnstileToken: opts.turnstileToken, onCall: opts.onCall })
    verification.languageFallback = lp.fallbackIds
    verification.translated = lp.translated
    if (lp.translated || lp.fallbackIds.length > 0) {
      validation = validateStrategies(profile, lp.strategies, validateCtx)
      response = applyValidation(response, validation)
    }
    verification.foreignFindings = response.findings.filter((f) => isForeignText(`${f.title} ${f.detail}`)).length
  }
  // the AI's wording is checked against the student's own data
  const ver = verifyAiText({
    profile,
    findings: response.findings,
    strategies: validation.strategies.map((v) => v.strategy),
    policyIds: req.context.policyIds,
    programId: req.context.student.programId,
    prereqs: validateCtx.prereqs ?? prereqMapFor(req.context.student.programId).map,
    probeTerm: req.context.standing.nextTerm,
  })
  verification.dropped = ver.dropped
  verification.downgraded = ver.downgraded
  const lang2 = ko ? 'ko' : 'en'
  const noted = addMilitaryAssumption(constraints, lang2, { findings: ver.findings, advisorQuestions: response.advisorQuestions, strategies: ver.strategies })
  const notedNext = addNextTermLeaveNote(constraints, req.context.standing.nextTerm, lang2, noted)
  const reval = validateStrategies(profile, notedNext.strategies, validateCtx)
  validation = validateStrategies(profile, addLastTermNotes(reval.strategies, lang2), validateCtx)
  response = { ...applyValidation(response, validation), findings: notedNext.findings, advisorQuestions: notedNext.advisorQuestions }
  if (!validation.strategies.some((v) => v.strategy.id === response.recommendation.strategyId)) {
    response = { ...response, recommendation: { strategyId: bestId(validation) ?? response.recommendation.strategyId, why: '' } }
  }
  return { ok: true, state: { goal: req.goal, lang: req.lang, context: req.context, response, validation, constraints, findings, meta: first.meta, repaired, repairRounds, repairMeta, verification } }
}

/** Words that turn a leave/campus mention into its opposite ("휴학 말고", "cancel the leave"): no constraint is read from such a request. */
const NEGATION = /말고|취소|하지\s*않|안\s*(?:쉬|쉴|할|갈)|없이|instead of|cancel|don'?t|do not|no leave|skip/i
const STATES_CREDITS = /\d{1,2}\s*(?:학점|credits?\b|cr\b)/i

/**
 * Constraints for a revision: what the goal already enforced plus leave/campus/military terms the chat request
 * names. A stated credit count in the request ("Fall 2027에 18학점") overrides the goal's per-term preference.
 */
export function constraintsForRequest(prev: GoalConstraints, request: string, hints: { asOf?: string; nextTerm?: string; currentTerm?: string } = {}): GoalConstraints {
  const fromReq = parseGoalConstraints(request, hints)
  const neg = NEGATION.test(request)
  const merged = neg
    ? { ...prev }
    : mergeConstraints(prev, { leaveTerms: fromReq.leaveTerms, fairfaxTerms: fromReq.fairfaxTerms, ...(prev.military ? {} : fromReq.military ? { military: fromReq.military } : {}) })
  if (!neg && fromReq.lastN) merged.lastN = fromReq.lastN
  if (STATES_CREDITS.test(request)) delete merged.perTermCredits
  return merged
}

export interface RestoreOptions extends ContextOptions {
  /** Constraints enforced earlier (the model's echo and the goal parse); merged with a fresh parse of the goal. */
  constraints?: GoalConstraints
}

/**
 * Rebuilds the state of an analysis from the strategies on screen (which the student may have edited), so a chat
 * revision runs through the same validation as the first answer. Nothing here calls a model.
 */
export function restoreState(profile: AcademicProfile, goal: string, strategies: Strategy[], opts: RestoreOptions = {}): AnalysisState {
  const req = buildAnalyzeRequest(profile, goal, opts)
  const ko = wantsKorean(req.goal, req.lang)
  const constraints = mergeConstraints(parseGoalConstraints(req.goal, { asOf: req.context.asOf, nextTerm: req.context.standing.nextTerm, currentTerm: req.context.standing.currentTerm ?? undefined, militaryTerms: opts.militaryTerms }), opts.constraints)
  const validateCtx: ValidateContext = { programId: req.context.student.programId, earliestTerm: req.context.standing.nextTerm, constraints, studentCampus: studentCampusOf(profile), minStrategies: 1, lang: ko ? 'ko' : 'en' }
  const validation = validateStrategies(profile, strategies, validateCtx)
  const kept = validation.strategies.map((v) => v.strategy)
  const response: StrategyResponse = {
    understanding: '',
    findings: [],
    strategies: kept,
    recommendation: { strategyId: kept[0]?.id ?? 'A', why: '' },
    nextActions: [],
    advisorQuestions: [],
  }
  return { goal: req.goal, lang: req.lang, context: req.context, response, validation, constraints, findings: codeFindings(profile, opts.lang), meta: { provider: '', model: '', latencyMs: 0 }, repaired: false, repairRounds: 0, verification: emptyVerification() }
}

export type RevisionResult =
  | { ok: true; state: AnalysisState; changes: Change[]; diffs: StrategyDiff[]; understanding: string }
  | { ok: false; error: string; message: string }

/** Applies a user change request (chat message or an edited plan description) to the current strategies. */
export async function runRevision(profile: AcademicProfile, prev: AnalysisState, request: string, transport: Transport, opts: RunOptions & { /** Only this strategy is sent to the model and only its answer is taken. */ targetId?: string } = {}): Promise<RevisionResult> {
  const target = opts.targetId
  const res = await transport.revise({
    goal: prev.goal,
    lang: prev.lang,
    context: prev.context,
    current: prev.validation.strategies.filter((v) => !target || v.strategy.id === target).map(toCompact),
    request: request.slice(0, 1500),
    mode: 'user',
    turnstileToken: opts.turnstileToken,
  })
  if (!res.ok) return { ok: false, error: res.error, message: res.message }
  if (target) {
    // one strategy was sent, so one comes back (under whatever id the model chose); anything else is ignored
    const own = res.data.strategies.find((s) => s.id === target) ?? (res.data.strategies.length === 1 ? { ...res.data.strategies[0]!, id: target } : undefined)
    if (!own) return { ok: false, error: 'invalid', message: 'the revised strategy is missing from the answer' }
    res.data = { ...res.data, strategies: [own], changes: res.data.changes.map((c) => ({ ...c, strategyId: target })) }
  }
  const now = opts.now ?? Date.now
  const startedAt = now()
  const merged: Strategy[] = mergeRevision(prev.response.strategies, res.data)
  // a user edit does not have to restore the number of strategies
  const ko = wantsKorean(prev.goal, prev.lang)
  const constraints = constraintsForRequest(prev.constraints, request, { asOf: prev.context.asOf, nextTerm: prev.context.standing.nextTerm, currentTerm: prev.context.standing.currentTerm ?? undefined })
  const validateCtx: ValidateContext = { programId: prev.context.student.programId, earliestTerm: prev.context.standing.nextTerm, constraints, studentCampus: studentCampusOf(profile), minStrategies: 1, lang: ko ? 'ko' : 'en' }
  let validation = validateStrategies(profile, merged, validateCtx)
  let meta = res.meta
  let repaired = false
  let repairRoundsUsed = 0
  let data = res.data
  if (validation.severe.length > 0 && opts.repair !== false) {
    const out = await repairLoop({
      profile, goal: prev.goal, lang: prev.lang, context: prev.context, constraints, validation, validateCtx, transport, allowNew: validation.strategies.length >= 2,
      turnstileToken: opts.turnstileToken, maxRounds: opts.maxRepairRounds ?? 2, budgetMs: opts.repairBudgetMs ?? 90_000, startedAt, now, sleep: opts.sleep, onCall: opts.onCall,
    })
    repairRoundsUsed = out.rounds
    if (out.accepted) {
      validation = out.validation
      repaired = true
      meta = out.meta ?? meta
      if (out.recommendation) data = { ...data, recommendation: out.recommendation }
    }
  }
  // same trust and language checks as the first answer (no extra model call)
  const verification: Verification = { ...(prev.verification ?? emptyVerification()) }
  {
    const done = completeStrategies(validation.strategies.map((v) => v.strategy), { profile, constraints, prereqs: validateCtx.prereqs ?? prereqMapFor(prev.context.student.programId).map, studentCampus: validateCtx.studentCampus ?? null, lang: ko ? 'ko' : 'en' })
    verification.completion = done.reports
    validation = validateStrategies(profile, done.strategies, validateCtx)
  }
  if (ko) {
    const lp = await languagePass({ validation, goal: prev.goal, lang: prev.lang, context: prev.context, transport, mayCall: false })
    if (lp.fallbackIds.length > 0) {
      validation = validateStrategies(profile, lp.strategies, validateCtx)
      verification.languageFallback = [...new Set([...verification.languageFallback, ...lp.fallbackIds])]
    }
  }
  const ver = verifyAiText({
    profile,
    findings: [],
    strategies: validation.strategies.map((v) => v.strategy),
    policyIds: prev.context.policyIds,
    programId: prev.context.student.programId,
    prereqs: validateCtx.prereqs ?? prereqMapFor(prev.context.student.programId).map,
    probeTerm: prev.context.standing.nextTerm,
  })
  verification.dropped = [...verification.dropped, ...ver.dropped]
  verification.downgraded += ver.downgraded
  validation = validateStrategies(profile, addLastTermNotes(validateStrategies(profile, ver.strategies, validateCtx).strategies, ko ? 'ko' : 'en'), validateCtx)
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
    state: { ...prev, response, validation, constraints, meta, repaired: prev.repaired || repaired, repairRounds: repairRoundsUsed, verification },
  }
}
