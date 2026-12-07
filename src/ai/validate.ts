import { compareTerms } from '../lib/terms.ts'
import { MASON_CORE } from '../plan/masonCore.ts'
import { courseNumber, MAX_CREDITS_SUMMER } from '../lib/engine.ts'
import { foreignParts } from './language.ts'
import { nearDuplicate } from './compare.ts'
import { emptyConstraints, type GoalConstraints, type RuleCampus } from './constraints.ts'
import {
  formatTerm,
  normalizeTerm,
  parseTerm,
  validatePlan,
  type Plan,
  type PlanValidation,
  type PrereqMap,
  type TermSummary,
  type ValidationIssue,
} from '../lib/engine.ts'
import { matchesOption, walkBlocks } from '../lib/match.ts'
import type { AcademicProfile } from '../lib/types.ts'
import { knownProgramCodes, prereqMapFor, resolveProgram } from './knowledge.ts'
import type { CompactStrategy, ReviseResponse, Strategy } from './schema.ts'

/* ---------- types ---------- */

export interface StrategyIssue {
  severity: 'error' | 'warning' | 'info'
  kind: string
  term?: string
  code?: string
  message: string
  /** A number the message is about (course count), for localized rewording. */
  n?: number
}

export interface ComputedPlan {
  graduationTerm: string | null
  plannedCredits: number
  projectedTotalCredits: number
  projectedUpperCredits: number
  creditsShortfall: number
  upperShortfall: number
  terms: TermSummary[]
}

export interface ValidatedStrategy {
  /** The strategy with graduationTermClaim replaced by the computed term when they differ. */
  strategy: Strategy
  issues: StrategyIssue[]
  computed: ComputedPlan
  /** The model's original claim (kept so the UI can show "AI said X, code says Y"). */
  originalClaim: string
}

export interface ValidationReport {
  strategies: ValidatedStrategy[]
  /** Ids of strategies that were dropped because they had no courses at all. */
  dropped: string[]
  /** Error-severity issues across all strategies, prefixed with the strategy id. */
  severe: string[]
  /** Everything else worth showing. */
  warnings: number
}

export interface ValidateContext {
  prereqs?: PrereqMap
  programId?: string
  /** Courses the model may name without a "확인 필요" label. Built from the profile + knowledge by default. */
  knownCodes?: ReadonlySet<string>
  korea?: boolean
  earliestTerm?: string
  /** Student constraints (goal parse merged with what the model echoed). Violations are severe. */
  constraints?: GoalConstraints
  /** Campus the student attends now; used to fill in "Other"/"None" on study terms. */
  studentCampus?: RuleCampus | null
  /** Fewer strategies than this is a severe issue. Default 2. */
  minStrategies?: number
  /** Language the student wrote the goal in. "ko" turns on the Korean-text warning. */
  lang?: 'ko' | 'en'
}

/* ---------- helpers ---------- */

const CODE_FMT = /^[A-Z]{2,5} \d{3}[A-Z]?$/

export function normalizeCode(raw: string): string {
  const t = raw.trim().toUpperCase().replace(/\s+/g, ' ')
  const m = /^([A-Z]{2,5})\s?(\d{3}[A-Z]?)$/.exec(t)
  return m ? `${m[1]} ${m[2]}` : t
}

const CONFIRM_RE = /확인\s*필요|confirm|verify|estimate|tbd/i

/** Codes the student's own data and the program knowledge mention. */
export function knownCodesFor(profile: AcademicProfile, programId: string | undefined): Set<string> {
  const out = new Set<string>(knownProgramCodes(programId))
  // official Mason Core lists (the planner picks open general-education slots from them)
  for (const c of MASON_CORE) out.add(c.code)
  for (const a of profile.attempts) out.add(a.code)
  walkBlocks(profile.requirements, (b) => {
    for (const c of b.courses) out.add(c.code)
    for (const o of b.stillNeeded.options) for (const c of o.codes) out.add(c)
    for (const o of b.rules) for (const c of o.codes) out.add(c)
  })
  return out
}

function openOptions(profile: AcademicProfile): Parameters<typeof matchesOption>[1][] {
  const out: Parameters<typeof matchesOption>[1][] = []
  walkBlocks(profile.requirements, (b) => {
    if (b.status !== 'complete') out.push(...b.stillNeeded.options)
  })
  return out
}

function toPlan(s: Strategy): Plan {
  return s.semesters.map((m) => ({
    term: normalizeTerm(m.term) || m.term,
    kind: m.kind,
    courses: (m.kind === 'leave' ? [] : m.courses).map((c) => ({ code: normalizeCode(c.code), credits: c.credits })),
  }))
}

/** The engine's own issue wording is authoritative; we pass it through unchanged. */
function fromEngine(i: ValidationIssue): StrategyIssue {
  return { severity: i.severity, kind: i.kind, term: i.term, code: i.code, message: i.message }
}

/** Campus the profile says the student attends, as a rule campus. */
export function studentCampusOf(profile: AcademicProfile): RuleCampus | null {
  const c = profile.student.campus ?? ''
  if (/fairfax/i.test(c)) return 'Fairfax'
  if (/korea|songdo|incheon|송도/i.test(c)) return 'Songdo'
  return null
}

const isRegular = (term: string): boolean => parseTerm(term)?.season !== 'Summer'
const isSong = (c: string): c is RuleCampus => c === 'Songdo' || c === 'Fairfax'

/**
 * Deterministic clean-up that needs no model: leave/intern terms get campus "None" and no courses when the
 * student asked for them, an omitted requested leave term inside the plan range is inserted, and
 * "Other"/"None" on a study term takes the campus of the previous term (or the student's campus).
 */
export function normalizeStrategy(strategy: Strategy, ctx: ValidateContext = {}): Strategy {
  const leave = new Set(ctx.constraints?.leaveTerms ?? [])
  const sems = strategy.semesters.map((m) => ({ ...m, term: normalizeTerm(m.term) || m.term }))
  const have = new Set(sems.map((m) => m.term))
  const parsed = sems.map((m) => parseTerm(m.term)).filter((t): t is NonNullable<typeof t> => t !== null)
  if (parsed.length > 0) {
    const first = parsed.reduce((a, b) => (compareTerms(a, b) <= 0 ? a : b))
    const last = parsed.reduce((a, b) => (compareTerms(a, b) >= 0 ? a : b))
    for (const t of leave) {
      if (!have.has(t) && compareTerms(t, first) > 0 && compareTerms(t, last) < 0) sems.push({ term: t, campus: 'None', kind: 'leave', courses: [] })
    }
  }
  sems.sort((a, b) => compareTerms(a.term, b.term))
  let prev: RuleCampus | null = ctx.studentCampus ?? null
  const out = sems.map((m) => {
    if (m.kind === 'leave' || m.kind === 'intern') {
      const required = leave.has(m.term)
      return { ...m, campus: 'None' as const, courses: m.kind === 'leave' || required ? [] : m.courses }
    }
    let campus = m.campus
    if (!isSong(campus) && prev) campus = prev
    if (isSong(campus)) prev = campus
    return { ...m, campus }
  })
  return { ...strategy, semesters: out }
}

/** Study terms that count toward "the last N semesters": regular, with courses, up to graduation. */
function studyTermsUntil(strategy: Strategy, until: string): Strategy['semesters'] {
  return strategy.semesters
    .filter((m) => m.kind === 'study' && m.courses.length > 0 && isRegular(m.term) && compareTerms(m.term, until) <= 0)
    .sort((a, b) => compareTerms(a.term, b.term))
}

/** The constraint rules. Pure; shared by validation and the repair prompt builder. */
export function constraintIssues(strategy: Strategy, graduationTerm: string | null, c: GoalConstraints): StrategyIssue[] {
  const out: StrategyIssue[] = []
  const last = strategy.semesters.map((m) => m.term).sort(compareTerms).at(-1)
  for (const t of c.leaveTerms) {
    const m = strategy.semesters.find((x) => x.term === t)
    if (!m) {
      if (last && compareTerms(t, last) < 0) out.push({ severity: 'error', kind: 'leave_missing', term: t, message: `${t} must be a leave term (student request) but the plan has no ${t} row. Add it as kind "leave" with no courses.` })
    } else if (m.kind !== 'leave' && m.kind !== 'intern') {
      out.push({ severity: 'error', kind: 'leave_violated', term: t, message: `${t} must be a leave term (student request) but it is planned as "${m.kind}" with ${m.courses.length} course(s). Make it "leave" with no courses and move the courses to other terms.` })
    } else if (m.courses.length > 0) {
      out.push({ severity: 'error', kind: 'leave_violated', term: t, message: `${t} must have no courses (student request).` })
    }
  }
  for (const t of c.fairfaxTerms) {
    const m = strategy.semesters.find((x) => x.term === t)
    if (m && m.kind === 'study' && m.campus !== 'Fairfax') out.push({ severity: 'error', kind: 'campus_rule', term: t, message: `${t} must be on the Fairfax campus (student request) but is on ${m.campus}.` })
  }
  if (c.lastN && graduationTerm) {
    const study = studyTermsUntil(strategy, graduationTerm)
    const tail = study.slice(-c.lastN.n)
    if (study.length < c.lastN.n) out.push({ severity: 'error', kind: 'campus_rule', message: `Student asked for the last ${c.lastN.n} semesters on ${c.lastN.campus}, but the plan has only ${study.length} study term(s).` })
    for (const m of tail) {
      if (m.campus !== c.lastN.campus) out.push({ severity: 'error', kind: 'campus_rule', term: m.term, message: `The last ${c.lastN.n} study terms must be on ${c.lastN.campus} (student request) but ${m.term} is on ${m.campus}.` })
    }
  }
  return out
}

/** Terms whose campus code must set to satisfy the campus rules (used to force the rule as a last resort). */
export function campusFixes(strategy: Strategy, graduationTerm: string | null, c: GoalConstraints): Map<string, RuleCampus> {
  const fixes = new Map<string, RuleCampus>()
  for (const i of constraintIssues(strategy, graduationTerm, c)) {
    if (i.kind !== 'campus_rule' || !i.term) continue
    const campus: RuleCampus = c.fairfaxTerms.includes(i.term) ? 'Fairfax' : c.lastN?.campus ?? 'Fairfax'
    fixes.set(i.term, campus)
  }
  return fixes
}

/* ---------- validation ---------- */

export function validateStrategy(profile: AcademicProfile, original: Strategy, ctx: ValidateContext = {}): ValidatedStrategy {
  const strategy = normalizeStrategy(original, ctx)
  const program = ctx.programId ?? resolveProgram(profile.student)?.id
  const prereqs = ctx.prereqs ?? prereqMapFor(program).map
  const known = ctx.knownCodes ?? knownCodesFor(profile, program)
  const options = openOptions(profile)
  const korea = ctx.korea ?? /korea|songdo|incheon|송도/i.test(profile.student.campus ?? '')
  const issues: StrategyIssue[] = []

  const plan = toPlan(strategy)
  const pv: PlanValidation = validatePlan(profile, plan, { prereqs })
  for (const i of pv.issues) issues.push(fromEngine(i))

  // per-semester sanity beyond the engine
  for (const m of strategy.semesters) {
    const t = parseTerm(m.term)
    if (!t) continue // engine already reported term_unrecognized
    const name = formatTerm(t)
    if (m.kind === 'summer' && t.season !== 'Summer') issues.push({ severity: 'warning', kind: 'kind_mismatch', term: name, message: `${name} is marked "summer" but is not a summer term.` })
    if (m.kind !== 'summer' && t.season === 'Summer' && m.courses.length > 0) issues.push({ severity: 'info', kind: 'kind_mismatch', term: name, message: `${name} is a summer term; Mason Korea summer is a short 5-week term with a limited course list (confirm offerings).` })
    if ((m.kind === 'leave') && m.courses.length > 0) issues.push({ severity: 'warning', kind: 'leave_with_courses', term: name, message: `${name} is a leave term but lists ${m.courses.length} course(s).` })
    if (ctx.earliestTerm && compareTerms(name, ctx.earliestTerm) < 0) {
      issues.push({ severity: 'error', kind: 'term_before_start', term: name, message: `${name} is before the first planning term (${ctx.earliestTerm}).` })
    }
  }
  // Mason Korea summer: ask the advisor before going past 12 credits (policy credit-load), so more is a hard error
  for (const m of strategy.semesters) {
    if (parseTerm(m.term)?.season !== 'Summer' || m.kind === 'leave') continue
    const credits = m.courses.reduce((n, c) => n + c.credits, 0)
    if (credits > MAX_CREDITS_SUMMER) {
      issues.push({ severity: 'error', kind: 'summer_overload', term: m.term, n: credits, message: `${m.term} is a summer term with ${credits} credits; Mason Korea summer allows at most ${MAX_CREDITS_SUMMER} without advisor approval. Cut ${m.term} to at most ${MAX_CREDITS_SUMMER} credits and move the removed courses to regular terms (up to 18 credits each) or later terms.` })
    }
  }
  if (strategy.semesters.length > 14) issues.push({ severity: 'warning', kind: 'plan_too_long', message: `Plan spans ${strategy.semesters.length} terms.` })

  // course-code hygiene
  for (const m of strategy.semesters) {
    for (const c of m.courses) {
      const code = normalizeCode(c.code)
      if (!CODE_FMT.test(code)) {
        issues.push({ severity: 'error', kind: 'bad_code', term: m.term, code: c.code, message: `"${c.code}" is not a valid course code.` })
        continue
      }
      if (known.has(code) || /^FREE [13]\d{2}$/.test(code)) continue
      if (options.some((o) => matchesOption(code, o) === true)) continue
      if (CONFIRM_RE.test(c.why)) {
        issues.push({ severity: 'info', kind: 'unverified_course', term: m.term, code, message: `${code} is not in your data or the knowledge base; the plan marks it as needing confirmation.` })
      } else {
        issues.push({ severity: 'warning', kind: 'unknown_course', term: m.term, code, message: `${code} appears nowhere in your audit, transcript or the program knowledge and is not labelled as needing confirmation.` })
      }
    }
  }

  // the last two semesters should not be a pile of courses or lower-level filler while upper-level credits are short
  const spent = strategy.semesters
    .filter((m) => m.kind !== 'leave' && m.kind !== 'intern' && m.courses.length > 0 && (pv.projectedGraduationTerm === null || compareTerms(m.term, pv.projectedGraduationTerm) <= 0))
    .sort((a, b) => compareTerms(a.term, b.term))
  for (const m of spent.slice(-2)) {
    if (m.courses.length > 6) issues.push({ severity: 'warning', kind: 'last_term_overload', term: m.term, n: m.courses.length, message: `${m.term} is one of the last two terms and has ${m.courses.length} courses (more than 6).` })
    const ts = pv.terms.find((t) => t.term === m.term)
    const upperBefore = ts ? ts.cumulativeUpper - ts.upperCredits : null
    if (upperBefore !== null && upperBefore < 45 && m.courses.every((c) => courseNumber(normalizeCode(c.code)) < 200)) {
      issues.push({ severity: 'warning', kind: 'last_term_filler', term: m.term, message: `${m.term} is one of the last two terms but holds only 100-level courses while upper-level credits (${upperBefore}/45) are still short.` })
    }
  }

  // the plan ends with upper-level credits still missing while the last two terms are light
  if (pv.upperShortfall > 0) {
    const tail = strategy.semesters
      .filter((m) => m.kind !== 'leave' && m.kind !== 'intern' && m.courses.length > 0 && parseTerm(m.term)?.season !== 'Summer')
      .sort((a, b) => compareTerms(a.term, b.term))
      .slice(-2)
    const light = tail.length === 2 && tail.every((m) => m.courses.reduce((n, c) => n + c.credits, 0) < 12)
    if (light) issues.push({ severity: 'warning', kind: 'last_terms_light', n: pv.upperShortfall, message: `The last two terms have under 12 credits each (${tail.map((m) => m.courses.reduce((n, c) => n + c.credits, 0)).join(' and ')}) while ${pv.upperShortfall} upper-level credits are still missing.` })
  }

  // Korean goal: names, theses and claims must be Korean
  if (ctx.lang === 'ko') {
    const parts = foreignParts(strategy)
    if (parts.length > 0) issues.push({ severity: 'warning', kind: 'language_mismatch', message: `Strategy ${strategy.id}: ${parts.join(', ')} are not in Korean although the student wrote in Korean.` })
  }

  // generic placeholders are only for unspecified free-elective credits, never for a named requirement
  let placeholderCredits = 0
  for (const m of strategy.semesters) {
    for (const c of m.courses) {
      if (!/^FREE [13]\d{2}$/.test(normalizeCode(c.code))) continue
      placeholderCredits += c.credits
      // code-filled open slots (v2 planner) name the requirement on purpose: the student picks the course
      if (c.satisfies.length > 0 && c.source !== 'code-fill') issues.push({ severity: 'warning', kind: 'placeholder_for_requirement', term: m.term, code: normalizeCode(c.code), message: `${normalizeCode(c.code)} is a generic placeholder but claims to satisfy "${c.satisfies[0]}". Name a concrete course code for requirement credits.` })
    }
  }
  if (placeholderCredits > 0) issues.push({ severity: 'info', kind: 'placeholder_credits', message: `${placeholderCredits} credits are generic free-elective placeholders (FREE ...).` })

  // Mason Korea: two regular Fairfax semesters (policy fairfax-two-semester-rule)
  if (korea) {
    const ffx = strategy.semesters.filter((m) => m.campus === 'Fairfax')
    const regular = ffx.filter((m) => parseTerm(m.term)?.season !== 'Summer' && m.kind === 'study')
    // a Fairfax summer only matters when it is standing in for a missing regular term
    if (regular.length < 2 && ffx.some((m) => parseTerm(m.term)?.season === 'Summer')) issues.push({ severity: 'warning', kind: 'fairfax_summer', message: 'A Fairfax summer term cannot replace the two required regular Fairfax semesters.' })
    if (ffx.length > 0 && regular.length < 2) issues.push({ severity: 'warning', kind: 'fairfax_two_semesters', message: `Only ${regular.length} regular Fairfax semester(s) planned; Mason Korea requires two (confirm what you already completed).` })
  }

  // graduation term: code computes, overwrites the claim
  const computed = pv.projectedGraduationTerm
  const claimRaw = strategy.graduationTermClaim
  const claimNorm = normalizeTerm(claimRaw)
  let claim = strategy.graduationTermClaim
  if (computed === null) {
    issues.push({
      severity: 'error',
      kind: 'plan_short',
      message: `The plan does not reach graduation: ${pv.creditsShortfall} credits and ${pv.upperShortfall} upper-level credits short at the end of the plan.`,
    })
    claim = ''
  } else if (claimNorm !== computed) {
    issues.push({
      severity: 'warning',
      kind: 'graduation_mismatch',
      message: `The AI claimed graduation in "${claimRaw || 'unspecified'}", but the plan's credits reach 120 / 45 upper-level in ${computed}. Showing ${computed}. (Major requirements are not verified by this check.)`,
    })
    claim = computed
  }

  issues.push(...constraintIssues(strategy, computed, ctx.constraints ?? emptyConstraints()))

  return {
    strategy: { ...strategy, graduationTermClaim: claim },
    issues,
    originalClaim: claimRaw,
    computed: {
      graduationTerm: computed,
      plannedCredits: pv.plannedCredits,
      projectedTotalCredits: pv.projectedTotalCredits,
      projectedUpperCredits: pv.projectedUpperCredits,
      creditsShortfall: pv.creditsShortfall,
      upperShortfall: pv.upperShortfall,
      terms: pv.terms,
    },
  }
}

export function validateStrategies(profile: AcademicProfile, strategies: readonly Strategy[], ctx: ValidateContext = {}): ValidationReport {
  const program = ctx.programId ?? resolveProgram(profile.student)?.id
  const shared: ValidateContext = {
    ...ctx,
    programId: program,
    prereqs: ctx.prereqs ?? prereqMapFor(program).map,
    knownCodes: ctx.knownCodes ?? knownCodesFor(profile, program),
    studentCampus: ctx.studentCampus === undefined ? studentCampusOf(profile) : ctx.studentCampus,
  }
  const dropped = strategies.filter((s) => s.semesters.every((m) => m.courses.length === 0)).map((s) => s.id)
  const kept = strategies.filter((s) => !dropped.includes(s.id))
  const validated = kept.map((s) => validateStrategy(profile, s, shared))
  // two strategies with the same term structure are one strategy shown twice: warn on the later one
  for (let j = 1; j < validated.length; j++) {
    const vj = validated[j]
    const twin = validated.slice(0, j).find((vi) => nearDuplicate(vi.strategy, vj!.strategy, vi.computed.graduationTerm, vj!.computed.graduationTerm))
    if (vj && twin) vj.issues.push({ severity: 'warning', kind: 'near_duplicate_strategy', message: `Strategy ${vj.strategy.id} has nearly the same term structure as strategy ${twin.strategy.id} (same graduation term, same leave/summer terms, within two courses of the same credits per term). Make it a different trade-off.` })
  }
  const severe: string[] = []
  let warnings = 0
  const min = ctx.minStrategies ?? 2
  if (validated.length < min) severe.push(`[all] Only ${validated.length} strategy returned; ${min}-3 genuinely different strategies are required.`)
  for (const v of validated) {
    for (const i of v.issues) {
      if (i.severity === 'error') severe.push(`[${v.strategy.id}] ${i.message}`)
      else if (i.severity === 'warning') warnings++
    }
  }
  return { strategies: validated, dropped, severe, warnings }
}

/* ---------- revision helpers ---------- */

/** Replaces strategies by id, appends new ones, keeps untouched ones in order. */
export function mergeRevision(prev: readonly Strategy[], rev: Pick<ReviseResponse, 'strategies'>): Strategy[] {
  const byId = new Map(rev.strategies.map((s) => [s.id, s]))
  const merged = prev.map((s) => byId.get(s.id) ?? s)
  for (const s of rev.strategies) if (!prev.some((p) => p.id === s.id)) merged.push(s)
  return merged
}

export function toCompact(v: ValidatedStrategy): CompactStrategy {
  const s = v.strategy
  return {
    id: s.id.slice(0, 40),
    name: s.name.slice(0, 100),
    thesis: s.thesis.slice(0, 300),
    graduationTerm: v.computed.graduationTerm ?? '',
    semesters: s.semesters.slice(0, 14).map((m) => ({
      term: m.term.slice(0, 20),
      campus: m.campus,
      kind: m.kind,
      courses: m.courses.slice(0, 10).map((c) => `${normalizeCode(c.code)}/${c.credits}`.slice(0, 24)),
    })),
  }
}

export interface StrategyDiff {
  strategyId: string
  graduationBefore: string | null
  graduationAfter: string | null
  /** Positive = later graduation, in regular+summer terms; null when either side never graduates. */
  termShift: number | null
  creditsBefore: number
  creditsAfter: number
  plannedBefore: number
  plannedAfter: number
  added: string[]
  removed: string[]
}

function courseKeys(s: Strategy): Set<string> {
  const out = new Set<string>()
  for (const m of s.semesters) for (const c of m.courses) out.add(`${normalizeCode(c.code)} @ ${normalizeTerm(m.term) || m.term}`)
  return out
}

/** Code-computed before/after for every strategy present on both sides (new/removed ones are listed with one side empty). */
export function diffStrategies(before: readonly ValidatedStrategy[], after: readonly ValidatedStrategy[]): StrategyDiff[] {
  const out: StrategyDiff[] = []
  const ids = [...new Set([...before.map((b) => b.strategy.id), ...after.map((a) => a.strategy.id)])]
  for (const id of ids) {
    const b = before.find((x) => x.strategy.id === id)
    const a = after.find((x) => x.strategy.id === id)
    const kb = b ? courseKeys(b.strategy) : new Set<string>()
    const ka = a ? courseKeys(a.strategy) : new Set<string>()
    const gb = b?.computed.graduationTerm ?? null
    const ga = a?.computed.graduationTerm ?? null
    out.push({
      strategyId: id,
      graduationBefore: gb,
      graduationAfter: ga,
      termShift: gb && ga ? termDistance(gb, ga) : null,
      creditsBefore: b?.computed.projectedTotalCredits ?? 0,
      creditsAfter: a?.computed.projectedTotalCredits ?? 0,
      plannedBefore: b?.computed.plannedCredits ?? 0,
      plannedAfter: a?.computed.plannedCredits ?? 0,
      added: [...ka].filter((k) => !kb.has(k)),
      removed: [...kb].filter((k) => !ka.has(k)),
    })
  }
  return out
}

function termDistance(a: string, b: string): number {
  const ta = parseTerm(a)
  const tb = parseTerm(b)
  if (!ta || !tb) return 0
  const idx = (t: { season: string; year: number }): number => t.year * 3 + ['Spring', 'Summer', 'Fall'].indexOf(t.season)
  return idx(tb) - idx(ta)
}

/** One-line issue strings for a repair request. */
export function issueLines(report: ValidationReport, max = 20): string[] {
  return report.severe.slice(0, max).map((s) => s.slice(0, 240))
}
