import { compareTerms } from '../lib/terms.ts'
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

/* ---------- validation ---------- */

export function validateStrategy(profile: AcademicProfile, strategy: Strategy, ctx: ValidateContext = {}): ValidatedStrategy {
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

  // Mason Korea: two regular Fairfax semesters (policy fairfax-two-semester-rule)
  if (korea) {
    const ffx = strategy.semesters.filter((m) => m.campus === 'Fairfax')
    const regular = ffx.filter((m) => parseTerm(m.term)?.season !== 'Summer' && m.kind === 'study')
    if (ffx.some((m) => parseTerm(m.term)?.season === 'Summer')) issues.push({ severity: 'warning', kind: 'fairfax_summer', message: 'A Fairfax summer term cannot replace the two required regular Fairfax semesters.' })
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
  const shared: ValidateContext = { ...ctx, programId: program, prereqs: ctx.prereqs ?? prereqMapFor(program).map, knownCodes: ctx.knownCodes ?? knownCodesFor(profile, program) }
  const validated = strategies.map((s) => validateStrategy(profile, s, shared))
  const severe: string[] = []
  let warnings = 0
  for (const v of validated) {
    for (const i of v.issues) {
      if (i.severity === 'error') severe.push(`[${v.strategy.id}] ${i.message}`)
      else if (i.severity === 'warning') warnings++
    }
  }
  return { strategies: validated, severe, warnings }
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
