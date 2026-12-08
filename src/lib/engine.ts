import { gradePoints, isPassingGrade, meetsMinGrade, normalizeGrade } from './grades.ts'
import { compareTerms, formatTerm, nextTerms, parseTerm, termIndex } from './terms.ts'
import type { AcademicProfile, CourseAttempt } from './types.ts'

export { GRADE_POINTS } from './grades.ts'
export { compareTerms, formatTerm, nextTerm, nextTerms, normalizeTerm, parseTerm, termIndex } from './terms.ts'
export type { Season, Term } from './terms.ts'

/* ---------- constants (make limits easy to change; sources must be verified) ---------- */

export const GRADUATION_CREDITS = 120
export const UPPER_LEVEL_CREDITS_REQUIRED = 45
/** TODO(source): GMU Academic Policies, "Course Load" / overload approval. Believed 18 credits per fall/spring term. */
export const MAX_CREDITS_FALL_SPRING = 18
/** TODO(source): GMU summer load limit. Placeholder - verify with the Registrar's summer session policy. */
export const MAX_CREDITS_SUMMER = 12
/** TODO(source): GMU full-time undergraduate minimum (12 credits fall/spring). */
export const FULL_TIME_MIN_CREDITS = 12

/* ---------- course helpers ---------- */

export function courseNumber(code: string): number {
  const m = /(\d{3})/.exec(code)
  return m ? Number(m[1]) : 0
}

/** GMU: 300-level and above is upper-division. */
export function isUpperLevel(code: string): boolean {
  return courseNumber(code) >= 300
}

const round2 = (n: number): number => Math.round(n * 100) / 100

/* ---------- repeats, GPA, credits ---------- */

const FAR_FUTURE = 'Fall 2099'

function attemptOrder(a: CourseAttempt, i: number): number {
  const t = parseTerm(a.term)
  return (t ? termIndex(t) : -1) * 10_000 + i
}

export interface RepeatResolution {
  /** Attempts whose grade counts toward GPA (letter grades only). */
  counted: CourseAttempt[]
  /** Letter-graded attempts replaced by a later/flagged attempt. */
  superseded: CourseAttempt[]
}

/**
 * Undergraduate repeat rule: only the most recent attempt of a course counts toward GPA.
 * If the transcript carries repeat flags ('E' = excluded, 'I' = included) those are authoritative,
 * because repeatable-for-credit courses legitimately appear more than once without flags.
 */
// George Mason University catalog, GAME 490: repeatable for up to nine degree credits.
const REPEATABLE_CREDITS = new Map([['GAME 490', 9]])

export function resolveRepeats(attempts: readonly CourseAttempt[]): RepeatResolution {
  const graded = attempts
    .map((a, i) => ({ a, i }))
    .filter(({ a }) => a.status === 'completed' && gradePoints(a.grade) !== undefined)
  const flagsPresent = attempts.some((a) => a.repeatFlag !== undefined && a.repeatFlag !== '')
  const byCode = new Map<string, { a: CourseAttempt; i: number }[]>()
  for (const g of graded) {
    const list = byCode.get(g.a.code)
    if (list) list.push(g)
    else byCode.set(g.a.code, [g])
  }
  const counted: CourseAttempt[] = []
  const superseded: CourseAttempt[] = []
  for (const list of byCode.values()) {
    if (list.length === 1) {
      const only = list[0]
      if (only) (only.a.repeatFlag?.toUpperCase() === 'E' ? superseded : counted).push(only.a)
      continue
    }
    const cap = REPEATABLE_CREDITS.get(list[0]?.a.code ?? '')
    if (cap !== undefined) {
      let used = 0
      for (const { a } of [...list].sort((x, y) => attemptOrder(y.a, y.i) - attemptOrder(x.a, x.i))) {
        if (a.repeatFlag?.toUpperCase() === 'E' || used + a.credits > cap) {
          superseded.push(a)
          continue
        }
        counted.push(a)
        used += a.credits
      }
      continue
    }
    const excluded = list.filter(({ a }) => a.repeatFlag?.toUpperCase() === 'E')
    if (excluded.length > 0 || flagsPresent) {
      for (const g of list) (g.a.repeatFlag?.toUpperCase() === 'E' ? superseded : counted).push(g.a)
      if (list.every(({ a }) => a.repeatFlag?.toUpperCase() === 'E')) {
        // every attempt flagged excluded is inconsistent: fall back to latest
        const latest = [...list].sort((x, y) => attemptOrder(y.a, y.i) - attemptOrder(x.a, x.i))[0]
        if (latest) {
          superseded.splice(superseded.indexOf(latest.a), 1)
          counted.push(latest.a)
        }
      }
      continue
    }
    const sorted = [...list].sort((x, y) => attemptOrder(y.a, y.i) - attemptOrder(x.a, x.i))
    const [latest, ...rest] = sorted
    if (latest) counted.push(latest.a)
    for (const r of rest) superseded.push(r.a)
  }
  return { counted, superseded }
}

export interface GpaResult {
  gpa: number | null
  gpaHours: number
  qualityPoints: number
}

export function computeGpa(attempts: readonly CourseAttempt[]): GpaResult {
  const { counted } = resolveRepeats(attempts)
  let hours = 0
  let points = 0
  for (const a of counted) {
    const p = gradePoints(a.grade)
    if (p === undefined) continue
    hours += a.credits
    points += a.credits * p
  }
  return {
    gpa: hours > 0 ? round2(points / hours) : null,
    gpaHours: round2(hours),
    qualityPoints: round2(points),
  }
}

export interface Standing extends GpaResult {
  /** Credits earned at Mason (repeats counted once). */
  institutionCredits: number
  transferCredits: number
  testCredits: number
  /** institution + transfer + test */
  earnedCredits: number
  /** Earned credits in 300+ courses (transfer/test included; verify equivalency with an advisor). */
  upperLevelCredits: number
  inProgressCredits: number
  lastCompletedTerm: string | null
}

function earnsCredit(a: CourseAttempt): boolean {
  if (a.status === 'transfer' || a.status === 'test') {
    const g = normalizeGrade(a.grade)
    return g === null || isPassingGrade(g)
  }
  return a.status === 'completed' && isPassingGrade(a.grade)
}

export function computeStanding(attempts: readonly CourseAttempt[]): Standing {
  const gpa = computeGpa(attempts)
  const { superseded } = resolveRepeats(attempts)
  const supersededSet = new Set(superseded)
  // credit-earning attempts; superseded repeats are skipped so repeats earn credit once
  let inst = 0
  let transfer = 0
  let test = 0
  let upper = 0
  let last: string | null = null
  const ordered = attempts
    .map((a, i) => ({ a, i }))
    .sort((x, y) => attemptOrder(y.a, y.i) - attemptOrder(x.a, x.i))
  for (const { a } of ordered) {
    if (a.status === 'completed' && a.term) {
      if (last === null || compareTerms(a.term, last) > 0) last = a.term
    }
    if (!earnsCredit(a) || supersededSet.has(a)) continue
    if (a.status === 'completed') inst += a.credits
    else if (a.status === 'transfer') transfer += a.credits
    else test += a.credits
    if (isUpperLevel(a.code)) upper += a.credits
  }
  const inProgress = attempts
    .filter((a) => a.status === 'in_progress')
    .reduce((s, a) => s + a.credits, 0)
  return {
    ...gpa,
    institutionCredits: round2(inst),
    transferCredits: round2(transfer),
    testCredits: round2(test),
    earnedCredits: round2(inst + transfer + test),
    upperLevelCredits: round2(upper),
    inProgressCredits: round2(inProgress),
    lastCompletedTerm: last,
  }
}

/** Compares our GPA arithmetic with what the transcript prints. */
export interface TranscriptVerification {
  computedGpa: number | null
  reportedGpa: number | null
  gpaMatches: boolean | null
  computedGpaHours: number
  reportedGpaHours: number | null
  computedQualityPoints: number
  reportedQualityPoints: number | null
  computedEarnedInstitution: number
  reportedEarnedInstitution: number | null
  /** Rows whose printed quality points differ from credits x grade value. */
  rowQualityMismatches: number
  /** True when everything that could be compared matched. */
  consistent: boolean | null
}

export function verifyAgainstTranscript(profile: Pick<AcademicProfile, 'attempts' | 'transcriptTotals'>): TranscriptVerification {
  const t = profile.transcriptTotals
  const ref = t?.institution ?? t?.overall
  const standing = computeStanding(profile.attempts)
  let rowMismatch = 0
  for (const a of profile.attempts) {
    const p = gradePoints(a.grade)
    if (a.status === 'completed' && a.qualityPoints !== undefined && p !== undefined) {
      if (Math.abs(a.qualityPoints - a.credits * p) > 0.011) rowMismatch++
    }
  }
  const gpaMatches = ref && standing.gpa !== null ? Math.abs(standing.gpa - ref.gpa) < 0.006 : null
  const checks: boolean[] = []
  if (gpaMatches !== null) checks.push(gpaMatches)
  if (ref) {
    checks.push(Math.abs(standing.gpaHours - ref.gpaHours) < 0.01)
    checks.push(Math.abs(standing.qualityPoints - ref.qualityPoints) < 0.06)
  }
  checks.push(rowMismatch === 0)
  return {
    computedGpa: standing.gpa,
    reportedGpa: ref?.gpa ?? null,
    gpaMatches,
    computedGpaHours: standing.gpaHours,
    reportedGpaHours: ref?.gpaHours ?? null,
    computedQualityPoints: standing.qualityPoints,
    reportedQualityPoints: ref?.qualityPoints ?? null,
    computedEarnedInstitution: standing.institutionCredits,
    reportedEarnedInstitution: ref?.earnedHours ?? null,
    rowQualityMismatches: rowMismatch,
    consistent: ref ? checks.every(Boolean) : null,
  }
}

/* ---------- projected GPA ---------- */

export interface HypotheticalGrade {
  code: string
  grade: string
  /** Needed for courses that are not already in progress. */
  credits?: number
  term?: string
  title?: string
}

export interface GpaProjection {
  current: number | null
  projected: number | null
  delta: number | null
  projectedGpaHours: number
}

/** In-progress courses matching a hypothetical code are completed with that grade; others are added as new attempts. */
export function projectGpa(attempts: readonly CourseAttempt[], hypotheticals: readonly HypotheticalGrade[]): GpaProjection {
  const current = computeGpa(attempts).gpa
  const used = new Set<number>()
  const next: CourseAttempt[] = [...attempts]
  for (const h of hypotheticals) {
    const grade = normalizeGrade(h.grade)
    const idx = next.findIndex((a, i) => a.status === 'in_progress' && a.code === h.code && !used.has(i))
    if (idx >= 0) {
      const base = next[idx]
      if (!base) continue
      used.add(idx)
      next[idx] = { ...base, status: 'completed', grade, credits: h.credits ?? base.credits }
    } else {
      const lastTerm = [...attempts]
        .filter((a) => a.term)
        .sort((x, y) => compareTerms(y.term, x.term))[0]?.term
      next.push({
        code: h.code,
        title: h.title ?? '',
        term: h.term ?? (lastTerm ? formatTerm(nextTerms(lastTerm, 1)[0] ?? { season: 'Fall', year: 2099 }) : FAR_FUTURE),
        credits: h.credits ?? 3,
        grade,
        status: 'completed',
      })
    }
  }
  const projected = computeGpa(next)
  return {
    current,
    projected: projected.gpa,
    delta: current !== null && projected.gpa !== null ? round2(projected.gpa - current) : null,
    projectedGpaHours: projected.gpaHours,
  }
}

/** Average GPA needed over `newCredits` more graded credits to reach `target` overall (null if not computable). */
export function requiredAverageGpa(current: GpaResult, newCredits: number, target: number): number | null {
  if (newCredits <= 0) return null
  const need = (target * (current.gpaHours + newCredits) - current.qualityPoints) / newCredits
  return round2(need)
}

/* ---------- credits to graduation ---------- */

export interface CreditSummary {
  earned: number
  inProgress: number
  upperEarned: number
  creditsRemaining: number
  upperRemaining: number
}

export function creditSummary(
  attempts: readonly CourseAttempt[],
  opts: { required?: number; upperRequired?: number } = {},
): CreditSummary {
  const required = opts.required ?? GRADUATION_CREDITS
  const upperRequired = opts.upperRequired ?? UPPER_LEVEL_CREDITS_REQUIRED
  const s = computeStanding(attempts)
  const inProg = attempts.filter((a) => a.status === 'in_progress')
  const inProgUpper = inProg.filter((a) => isUpperLevel(a.code)).reduce((n, a) => n + a.credits, 0)
  return {
    earned: s.earnedCredits,
    inProgress: s.inProgressCredits,
    upperEarned: s.upperLevelCredits,
    creditsRemaining: Math.max(0, round2(required - s.earnedCredits - s.inProgressCredits)),
    upperRemaining: Math.max(0, round2(upperRequired - s.upperLevelCredits - inProgUpper)),
  }
}

/* ---------- plan validation ---------- */

export interface PlanCourse {
  code: string
  credits: number
  title?: string
}
export interface PlanTerm {
  term: string
  courses: PlanCourse[]
  kind?: 'study' | 'leave' | 'summer' | 'intern'
}
export type Plan = PlanTerm[]

/** Prerequisite expression: a code, a leaf with options, or all/any combinations. */
export type PrereqExpr =
  | string
  | { code: string; minGrade?: string; coreq?: boolean }
  | { all: PrereqExpr[] }
  | { any: PrereqExpr[] }
export type PrereqMap = Readonly<Record<string, PrereqExpr>>

export type IssueKind =
  | 'duplicate_passed'
  | 'duplicate_in_progress'
  | 'duplicate_in_plan'
  | 'repeat_credit_limit'
  | 'retake'
  | 'overload'
  | 'prereq'
  | 'prereq_assumes_in_progress'
  | 'term_unrecognized'
  | 'term_order'
  | 'term_not_future'
  | 'bad_credits'

export interface ValidationIssue {
  severity: 'error' | 'warning' | 'info'
  kind: IssueKind
  term?: string
  code?: string
  message: string
}

export interface TermSummary {
  term: string
  credits: number
  upperCredits: number
  cumulativeCredits: number
  cumulativeUpper: number
}

export interface PlanValidation {
  issues: ValidationIssue[]
  terms: TermSummary[]
  earnedNow: number
  inProgress: number
  plannedCredits: number
  projectedTotalCredits: number
  projectedUpperCredits: number
  creditsShortfall: number
  upperShortfall: number
  /** First term at which credit totals reach the targets, or null if the plan does not get there. */
  projectedGraduationTerm: string | null
  /** Courses in the plan that had no entry in the prereq map (not checked). */
  prereqUnchecked: string[]
  /** Credit totals only: requirement-by-requirement completion is NOT verified here. */
  note: string
}

export interface ValidateOptions {
  prereqs?: PrereqMap
  graduationCredits?: number
  upperRequired?: number
  maxFallSpring?: number
  maxSummer?: number
}

type Have = { code: string; grade: string | null; assumed: boolean }

function evalPrereq(
  expr: PrereqExpr,
  have: ReadonlyMap<string, Have>,
  sameTerm: ReadonlySet<string>,
  unmet: string[],
  assumed: Set<string>,
): boolean {
  if (typeof expr === 'string') return evalPrereq({ code: expr }, have, sameTerm, unmet, assumed)
  if ('all' in expr) {
    let ok = true
    for (const e of expr.all) if (!evalPrereq(e, have, sameTerm, unmet, assumed)) ok = false
    return ok
  }
  if ('any' in expr) {
    const local: string[] = []
    const localAssumed = new Set<string>()
    for (const e of expr.any) if (evalPrereq(e, have, sameTerm, local, localAssumed)) {
      for (const a of localAssumed) assumed.add(a)
      return true
    }
    // a long list (any Mason Core literature course): two examples and the count
    unmet.push(local.length > 5 ? `one of ${local.length} courses (e.g. ${local.slice(0, 2).join(', ')})` : `one of (${local.join(' or ') || '?'})`)
    return false
  }
  const h = have.get(expr.code)
  if (h && (h.assumed || meetsMinGrade(h.grade, expr.minGrade))) {
    if (h.assumed) assumed.add(expr.code)
    return true
  }
  if (expr.coreq && sameTerm.has(expr.code)) return true
  unmet.push(expr.minGrade ? `${expr.code} (min ${expr.minGrade})` : expr.code)
  return false
}

function limitFor(term: string, o: Required<Pick<ValidateOptions, 'maxFallSpring' | 'maxSummer'>>): number {
  return parseTerm(term)?.season === 'Summer' ? o.maxSummer : o.maxFallSpring
}

export function validatePlan(
  profile: Pick<AcademicProfile, 'attempts'>,
  plan: Plan,
  options: ValidateOptions = {},
): PlanValidation {
  const required = options.graduationCredits ?? GRADUATION_CREDITS
  const upperRequired = options.upperRequired ?? UPPER_LEVEL_CREDITS_REQUIRED
  const limits = {
    maxFallSpring: options.maxFallSpring ?? MAX_CREDITS_FALL_SPRING,
    maxSummer: options.maxSummer ?? MAX_CREDITS_SUMMER,
  }
  const issues: ValidationIssue[] = []
  const standing = computeStanding(profile.attempts)
  const inProgress = profile.attempts.filter((a) => a.status === 'in_progress')

  // best passing attempt per code (for duplicate checks and prereq grades)
  const passed = new Map<string, Have>()
  for (const a of profile.attempts) {
    if (!earnsCredit(a)) continue
    const prev = passed.get(a.code)
    if (!prev || (gradePoints(a.grade) ?? 0) >= (gradePoints(prev.grade) ?? 0)) {
      passed.set(a.code, { code: a.code, grade: a.grade, assumed: false })
    }
  }
  const inProgCodes = new Map<string, string>()
  for (const a of inProgress) inProgCodes.set(a.code, a.term)
  const lastInProgressTerm = inProgress
    .map((a) => a.term)
    .filter(Boolean)
    .sort(compareTerms)
    .pop()
  const failedCodes = new Set(
    profile.attempts.filter((a) => a.status === 'completed' && !isPassingGrade(a.grade) && gradePoints(a.grade) === 0).map((a) => a.code),
  )

  // order terms; report problems
  const parsed = plan.map((pt, idx) => ({ pt, idx, t: parseTerm(pt.term) }))
  for (const p of parsed) {
    if (!p.t) issues.push({ severity: 'error', kind: 'term_unrecognized', term: p.pt.term, message: `Term "${p.pt.term}" is not a recognised term (use e.g. "Fall 2026").` })
  }
  const valid = parsed.filter((p): p is typeof p & { t: NonNullable<typeof p.t> } => p.t !== null)
  const sortedTerms = [...valid].sort((a, b) => termIndex(a.t) - termIndex(b.t) || a.idx - b.idx)
  for (let i = 1; i < sortedTerms.length; i++) {
    const prev = sortedTerms[i - 1]
    const cur = sortedTerms[i]
    if (prev && cur && termIndex(prev.t) === termIndex(cur.t)) {
      issues.push({ severity: 'error', kind: 'term_order', term: cur.pt.term, message: `Term ${formatTerm(cur.t)} appears more than once in the plan.` })
    }
  }
  if (valid.some((p, i) => sortedTerms[i] !== p)) {
    issues.push({ severity: 'info', kind: 'term_order', message: 'Plan terms were not in chronological order; they were evaluated in date order.' })
  }

  const have = new Map<string, Have>(passed)
  for (const a of inProgress) if (!have.has(a.code)) have.set(a.code, { code: a.code, grade: null, assumed: true })

  const seenInPlan = new Map<string, string>()
  const repeatCredits = new Map<string, number>()
  const superseded = new Set(resolveRepeats(profile.attempts).superseded)
  for (const attempt of profile.attempts) {
    if (!REPEATABLE_CREDITS.has(attempt.code) || superseded.has(attempt)) continue
    if (earnsCredit(attempt) || attempt.status === 'in_progress') {
      repeatCredits.set(attempt.code, (repeatCredits.get(attempt.code) ?? 0) + attempt.credits)
    }
  }
  const terms: TermSummary[] = []
  let cum = standing.earnedCredits + standing.inProgressCredits
  const inProgUpper = inProgress.filter((a) => isUpperLevel(a.code)).reduce((n, a) => n + a.credits, 0)
  let cumUpper = standing.upperLevelCredits + inProgUpper
  let plannedCredits = 0
  let projectedGraduationTerm: string | null =
    cum >= required && cumUpper >= upperRequired ? (lastInProgressTerm ?? standing.lastCompletedTerm ?? null) : null
  const prereqUnchecked: string[] = []
  let lastPlannedTerm: string | null = null

  for (const { pt, t } of sortedTerms) {
    const termName = formatTerm(t)
    if (lastInProgressTerm && compareTerms(termName, lastInProgressTerm) <= 0) {
      issues.push({ severity: 'warning', kind: 'term_not_future', term: termName, message: `${termName} is not after your current in-progress term (${lastInProgressTerm}).` })
    }
    const sameTerm = new Set(pt.courses.map((c) => c.code))
    let termCredits = 0
    let termUpper = 0
    const addedThisTerm: Have[] = []
    for (const c of pt.courses) {
      if (!Number.isFinite(c.credits) || c.credits < 0 || c.credits > 24) {
        issues.push({ severity: 'error', kind: 'bad_credits', term: termName, code: c.code, message: `${c.code} has an invalid credit value (${String(c.credits)}).` })
        continue
      }
      let counts = true
      const dupAt = seenInPlan.get(c.code)
      const repeatCap = REPEATABLE_CREDITS.get(c.code)
      if (repeatCap !== undefined) {
        const already = repeatCredits.get(c.code) ?? 0
        if (dupAt === termName || inProgCodes.get(c.code) === termName || already + c.credits > repeatCap) {
          issues.push({ severity: 'error', kind: 'repeat_credit_limit', term: termName, code: c.code, message: `${c.code} must be repeated in separate terms within the ${repeatCap}-credit degree limit.` })
          counts = false
        } else {
          repeatCredits.set(c.code, already + c.credits)
        }
      } else {
        if (dupAt) {
          issues.push({ severity: 'error', kind: 'duplicate_in_plan', term: termName, code: c.code, message: `${c.code} is planned twice (${dupAt} and ${termName}).` })
          counts = false
        }
        const prior = passed.get(c.code)
        if (prior) {
          const retake = (gradePoints(prior.grade) ?? 4) < 2
          issues.push({
            severity: retake ? 'warning' : 'error',
            kind: retake ? 'retake' : 'duplicate_passed',
            term: termName,
            code: c.code,
            message: retake
              ? `${c.code} was already passed with ${prior.grade ?? 'credit'}; retaking replaces the grade but adds no credits.`
              : `${c.code} is already completed (${prior.grade ?? 'credit'}). Remove it or confirm it is a deliberate retake.`,
          })
          counts = false
        } else if (inProgCodes.has(c.code)) {
          issues.push({ severity: 'error', kind: 'duplicate_in_progress', term: termName, code: c.code, message: `${c.code} is already in progress (${inProgCodes.get(c.code) || 'current term'}).` })
          counts = false
        } else if (failedCodes.has(c.code)) {
          issues.push({ severity: 'info', kind: 'retake', term: termName, code: c.code, message: `${c.code} is a retake of a failed attempt.` })
        }
      }
      seenInPlan.set(c.code, termName)
      // prerequisites
      const expr = options.prereqs?.[c.code]
      if (options.prereqs) {
        if (expr === undefined) prereqUnchecked.push(c.code)
        else {
          const unmet: string[] = []
          const assumed = new Set<string>()
          if (!evalPrereq(expr, have, sameTerm, unmet, assumed)) {
            issues.push({ severity: 'error', kind: 'prereq', term: termName, code: c.code, message: `${c.code} requires ${unmet.join(' and ')} before ${termName}.` })
          } else if (assumed.size > 0) {
            issues.push({ severity: 'info', kind: 'prereq_assumes_in_progress', term: termName, code: c.code, message: `${c.code} prerequisites rely on in-progress ${[...assumed].join(', ')} being passed.` })
          }
        }
      }
      if (counts) {
        termCredits += c.credits
        if (isUpperLevel(c.code)) termUpper += c.credits
        addedThisTerm.push({ code: c.code, grade: null, assumed: true })
      }
    }
    for (const h of addedThisTerm) if (!have.has(h.code)) have.set(h.code, h)
    const limit = limitFor(termName, limits)
    const allCredits = pt.courses.reduce((s, c) => s + (Number.isFinite(c.credits) ? c.credits : 0), 0)
    if (allCredits > limit) {
      issues.push({ severity: 'warning', kind: 'overload', term: termName, message: `${termName} has ${allCredits} credits (limit ${limit} without special approval).` })
    }
    cum += termCredits
    cumUpper += termUpper
    plannedCredits += termCredits
    terms.push({ term: termName, credits: round2(termCredits), upperCredits: round2(termUpper), cumulativeCredits: round2(cum), cumulativeUpper: round2(cumUpper) })
    if (projectedGraduationTerm === null && cum >= required && cumUpper >= upperRequired) projectedGraduationTerm = termName
    if (termCredits > 0) lastPlannedTerm = termName
  }
  // credits can reach 120/45 before the planned courses end (transfer or extra electives, required courses still
  // left): the student finishes with the last planned term, not when the count first passes 120
  if (projectedGraduationTerm !== null && lastPlannedTerm !== null && compareTerms(lastPlannedTerm, projectedGraduationTerm) > 0) projectedGraduationTerm = lastPlannedTerm

  return {
    issues,
    terms,
    earnedNow: standing.earnedCredits,
    inProgress: standing.inProgressCredits,
    plannedCredits: round2(plannedCredits),
    projectedTotalCredits: round2(cum),
    projectedUpperCredits: round2(cumUpper),
    creditsShortfall: Math.max(0, round2(required - cum)),
    upperShortfall: Math.max(0, round2(upperRequired - cumUpper)),
    projectedGraduationTerm,
    prereqUnchecked: [...new Set(prereqUnchecked)],
    note: 'Credit totals only. Individual degree requirements are not verified by this check.',
  }
}
