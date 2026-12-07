import { compareTerms } from '../lib/terms.ts'
import type { AcademicProfile } from '../lib/types.ts'
import { candidates as buildCandidates, type Candidate, type ScheduleInput } from '../plan/scheduler.ts'
import { addCoreCrossCheck, addFairfaxRules, addLastTermNotes, addMilitaryAssumption, addNextTermLeaveNote, addPlanTotals } from './annotate.ts'
import { buildAnalyzeRequest } from './context.ts'
import { cleanModelConstraints, mergeConstraints, parseGoalConstraints, type GoalConstraints } from './constraints.ts'
import { knownProgramCodes, prereqMapFor, resolveProgram } from './knowledge.ts'
import { codesIn } from './prereqs.ts'
import { wantsKorean } from './language.ts'
import { codeFindings, emptyVerification, type AnalysisResult, type RunOptions, type Transport } from './pipeline.ts'
import type { AdviseResponse, CandidatePlan, Strategy, StrategyResponse } from './schema.ts'
import { studentCampusOf, validateStrategies, type ValidateContext } from './validate.ts'
import { verifyAiText } from './verify.ts'

/**
 * v2 analysis (docs/DESIGN-v2.md): code parses the goal and builds 3-5 candidate plans; ONE model call advises
 * (recommendation, pros/cons/risks per plan, findings, next actions). If the model read the goal's constraints
 * differently, code reschedules with the merged constraints; the advice stays keyed by plan id (the policy).
 * Output has the same shape as v1, so the UI does not change.
 */

const sameConstraints = (a: GoalConstraints, b: GoalConstraints): boolean =>
  JSON.stringify([[...a.leaveTerms].sort(), [...a.fairfaxTerms].sort(), a.lastN ?? null, a.perTermCredits ?? null]) ===
  JSON.stringify([[...b.leaveTerms].sort(), [...b.fairfaxTerms].sort(), b.lastN ?? null, b.perTermCredits ?? null])

function compact(c: Candidate): CandidatePlan {
  return {
    id: c.strategy.id,
    name: c.strategy.name,
    graduationTerm: c.metrics.graduationTerm,
    terms: c.metrics.terms,
    summers: c.metrics.summers,
    maxLoad: c.metrics.maxLoad,
    openCredits: c.metrics.openCredits,
    semesters: c.strategy.semesters.map((m) => ({ term: m.term, campus: m.campus, kind: m.kind, credits: m.courses.reduce((n, x) => n + x.credits, 0), courses: m.courses.map((x) => x.code) })),
  }
}

/** Plan ids are the policy ids, so advice survives a reschedule. */
function plans(inp: ScheduleInput): Candidate[] {
  return buildCandidates(inp).map((c) => ({ ...c, strategy: { ...c.strategy, id: c.policy } }))
}

const HANGUL = /[가-힯]/
function merge(list: readonly Candidate[], advice: AdviseResponse | null, lang: 'ko' | 'en' = 'ko'): Strategy[] {
  // an English answer keeps only English prose (the model sometimes slips into Korean)
  const fits = (text: string): boolean => lang === 'ko' || !HANGUL.test(text)
  return list.map((c) => {
    const a = advice?.options.find((o) => o.id === c.strategy.id)
    if (!a) return c.strategy
    const keep = <T extends { text: string }>(xs: T[]): T[] => xs.filter((x) => fits(x.text))
    return { ...c.strategy, thesis: a.thesis && fits(a.thesis) ? a.thesis : c.strategy.thesis, pros: keep(a.pros), cons: keep(a.cons), risks: [...keep(a.risks), ...c.strategy.risks] }
  })
}

/** Tap answers (src/app/quick.ts) win; free text adds what it states on top. */
export function unionConstraints(preset: GoalConstraints, parsed: GoalConstraints): GoalConstraints {
  const uniq = (a: string[]) => [...new Set(a)]
  return {
    leaveTerms: uniq([...preset.leaveTerms, ...parsed.leaveTerms]),
    fairfaxTerms: uniq([...preset.fairfaxTerms, ...parsed.fairfaxTerms]).filter((t) => !preset.leaveTerms.includes(t)),
    ...(preset.lastN ?? parsed.lastN ? { lastN: preset.lastN ?? parsed.lastN } : {}),
    ...(preset.perTermCredits ?? parsed.perTermCredits ? { perTermCredits: preset.perTermCredits ?? parsed.perTermCredits } : {}),
    ...(preset.military ?? parsed.military ? { military: preset.military ?? parsed.military } : {}),
    ...(preset.noFairfax ? { noFairfax: true } : {}),
    ...(preset.registered?.length || parsed.registered?.length ? { registered: uniq([...(preset.registered ?? []), ...(parsed.registered ?? [])]) } : {}),
  }
}

/**
 * Every Mason Korea student must spend two regular semesters at Fairfax (knowledge: fairfax-two-semester-rule),
 * normally the last two. Without a stated choice, plans put them there; "not going" or named terms win.
 */
export const withFairfaxDefault = (c: GoalConstraints, campus: string | null): GoalConstraints =>
  campus === 'Songdo' && !c.lastN && c.fairfaxTerms.length === 0 && !c.noFairfax ? { ...c, lastN: { n: 2, campus: 'Fairfax' } } : c

/** A term with a credit ceiling (internship with classes) is a study term, whatever the goal text or model said. */
const withoutCapped = (c: GoalConstraints, caps?: Record<string, number>): GoalConstraints =>
  caps && Object.keys(caps).length > 0 ? { ...c, leaveTerms: c.leaveTerms.filter((t) => !(t in caps)) } : c

export interface V2Options extends RunOptions {
  /** Constraints from the tap answers. */
  preset?: GoalConstraints
  /** Per-term credit ceilings from the tap answers (internship with classes). */
  termCaps?: Record<string, number>
}

/** Code-only plans for the instant view (no AI): same candidates the advise call would get, validated. */
export function codePlans(profile: AcademicProfile, goal: string, opts: V2Options = {}) {
  const req = buildAnalyzeRequest(profile, goal || '-', opts)
  const ko = wantsKorean(req.goal, req.lang)
  const programId = req.context.student.programId
  const prereqs = prereqMapFor(programId).map
  const studentCampus = studentCampusOf(profile)
  const parsed = parseGoalConstraints(goal, { asOf: req.context.asOf, nextTerm: req.context.standing.nextTerm, currentTerm: req.context.standing.currentTerm ?? undefined, militaryTerms: opts.militaryTerms })
  const constraints = withFairfaxDefault(withoutCapped(opts.preset ? unionConstraints(opts.preset, parsed) : parsed, opts.termCaps), studentCampus)
  const list = plans({ profile, prereqs, startTerm: req.context.standing.nextTerm, studentCampus, lang: ko ? 'ko' : 'en', programCodes: knownProgramCodes(programId), constraints, termCaps: opts.termCaps })
  const validation = validateStrategies(profile, list.map((c) => c.strategy), { programId, earliestTerm: req.context.standing.nextTerm, constraints, studentCampus, lang: ko ? 'ko' : 'en', prereqs })
  return { nextTerm: req.context.standing.nextTerm, constraints, candidates: list, validation }
}

export async function runAnalysisV2(profile: AcademicProfile, goal: string, transport: Transport, opts: V2Options = {}): Promise<AnalysisResult> {
  const lang = opts.lang
  const findings = codeFindings(profile, lang)
  const req = buildAnalyzeRequest(profile, goal, opts)
  const ko = wantsKorean(req.goal, req.lang)
  const lang2 = ko ? 'ko' : 'en'
  const programId = req.context.student.programId
  const prereqs = prereqMapFor(programId).map
  const studentCampus = studentCampusOf(profile)
  const hints = { asOf: req.context.asOf, nextTerm: req.context.standing.nextTerm, currentTerm: req.context.standing.currentTerm ?? undefined, militaryTerms: opts.militaryTerms }
  const parsedGoal = parseGoalConstraints(req.goal, hints)
  const fromGoal = withFairfaxDefault(withoutCapped(opts.preset ? unionConstraints(opts.preset, parsedGoal) : parsedGoal, opts.termCaps), studentCampus)
  const base: Omit<ScheduleInput, 'constraints'> = { profile, prereqs, startTerm: req.context.standing.nextTerm, studentCampus, lang: lang2, programCodes: knownProgramCodes(programId), termCaps: opts.termCaps }
  let constraints = fromGoal
  let list = plans({ ...base, constraints })

  if (!transport.advise) return { ok: false, error: 'not_supported', message: 'This transport has no advise call.', findings }
  opts.onCall?.('analyze')
  const res = await transport.advise({ goal: req.goal, lang: req.lang, context: req.context, candidates: list.map(compact), ...(opts.turnstileToken ? { turnstileToken: opts.turnstileToken } : {}) })
  if (!res.ok) return { ok: false, error: res.error, message: res.message, findings }
  const advice = res.data

  // the model may have read leave terms / campus rules / a credit load that the parser missed: reschedule (no new call)
  const fromModel = cleanModelConstraints(advice.constraints)
  const merged = withoutCapped(mergeConstraints(fromGoal, fromModel), opts.termCaps)
  const perTerm = advice.constraints?.perTermCredits
  if (!merged.perTermCredits && typeof perTerm === 'number' && perTerm >= 6 && perTerm <= 18 && /\d{1,2}\s*(?:학점|credits?\b|cr\b)/i.test(req.goal)) merged.perTermCredits = perTerm
  if (!sameConstraints(merged, constraints)) {
    constraints = merged
    list = plans({ ...base, constraints })
  }

  const validateCtx: ValidateContext = { programId, earliestTerm: req.context.standing.nextTerm, constraints, studentCampus, lang: lang2, prereqs }
  let validation = validateStrategies(profile, merge(list, advice, lang2), validateCtx)
  const ver = verifyAiText({ profile, findings: advice.findings, strategies: validation.strategies.map((v) => v.strategy), policyIds: req.context.policyIds, programId, prereqs, probeTerm: req.context.standing.nextTerm })
  const verification = { ...emptyVerification(), dropped: ver.dropped, downgraded: ver.downgraded }
  const noted = addMilitaryAssumption(constraints, lang2, { findings: ver.findings, advisorQuestions: advice.advisorQuestions, strategies: ver.strategies })
  const notedNext0 = addNextTermLeaveNote(constraints, req.context.standing.nextTerm, lang2, noted)
  const core = Object.entries(resolveProgram(profile.student)?.keyCourses ?? {}).filter(([k]) => /core/i.test(k)).flatMap(([, v]) => (Array.isArray(v) ? v : [v]).filter((x) => !/\bor\b/i.test(x)).flatMap(codesIn))
  const st = req.context.standing
  const notedNext = addPlanTotals(Math.max(st.creditsToGraduate, st.upperToGraduate), lang2, addCoreCrossCheck(profile, core, lang2, addFairfaxRules(constraints, lang2, notedNext0)))
  validation = validateStrategies(profile, addLastTermNotes(validateStrategies(profile, notedNext.strategies, validateCtx).strategies, lang2), validateCtx)

  const strategies = validation.strategies.map((v) => v.strategy)
  const earliest = [...list].sort((a, b) => compareTerms(a.metrics.graduationTerm, b.metrics.graduationTerm))[0]?.strategy.id
  const recommended = strategies.some((s) => s.id === advice.recommendation.strategyId) ? advice.recommendation : { strategyId: earliest ?? strategies[0]?.id ?? '', why: '' }
  const response: StrategyResponse = {
    understanding: advice.understanding,
    constraints: advice.constraints,
    findings: notedNext.findings,
    strategies,
    recommendation: recommended,
    nextActions: advice.nextActions,
    advisorQuestions: notedNext.advisorQuestions,
  }
  return { ok: true, state: { goal: req.goal, lang: req.lang, context: req.context, response, validation, constraints, findings, meta: res.meta, repaired: false, repairRounds: 0, verification } }
}
