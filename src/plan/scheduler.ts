import { computeStanding, isUpperLevel, validatePlan, type PrereqExpr, type PrereqMap } from '../lib/engine.ts'
import { gradePoints, isPassingGrade, meetsMinGrade } from '../lib/grades.ts'
import { matchesOption, matchesPattern } from '../lib/match.ts'
import { compareTerms, formatTerm, nextTerm, parseTerm } from '../lib/terms.ts'
import { KNOWN_ATTRIBUTES } from '../knowledge/attributes.ts'
import type { AcademicProfile, RequirementBlock, StillNeededOption } from '../lib/types.ts'
import type { GoalConstraints, RuleCampus } from '../ai/constraints.ts'
import type { Claim, Strategy, StrategyCourse, StrategySemester } from '../ai/schema.ts'

/**
 * v2 planner (docs/DESIGN-v2.md): code builds the semester plans, the AI only advises.
 *  1. requirementSlots: open "take at least" audit rules -> concrete courses (explicit codes, then program codes that
 *     match a pool pattern), missing prerequisites, then FREE slots for pools/attributes code cannot pick and for the
 *     120 / 45 upper-level totals.
 *  2. schedule: topological order (longest downstream prerequisite chain first) + greedy fill under a load policy,
 *     leave terms, Fairfax terms and "last N terms" campus rules.
 *  3. candidates: several policies, de-duplicated by their term structure, so the options really differ.
 * Course offerings are unknown: every course is assumed to be offered every regular term (labelled).
 */

export interface Slot {
  code: string
  credits: number
  /** Requirement block titles this course is meant to satisfy. */
  satisfies: string[]
  kind: 'named' | 'pool' | 'prereq' | 'open' | 'upper' | 'free'
  /** Belongs to the declared major (scheduled earlier by the major-first policy). */
  major: boolean
  /** Human note on why it is in the plan (requirement text for open slots). */
  note: string
  /** For open slots: the rule they stand for (lets a planned course with the right attribute fill it). */
  rule?: StillNeededOption
}

export interface ScheduleInput {
  profile: AcademicProfile
  constraints: GoalConstraints
  prereqs: PrereqMap
  /** First term that may hold planned courses ("Fall 2026"). */
  startTerm: string
  studentCampus: RuleCampus | null
  lang: 'ko' | 'en'
  /** Course codes from the program knowledge base, used to pick concrete courses for pool rules. */
  programCodes?: ReadonlySet<string>
  /** Credit ceiling for specific terms (e.g. an internship term with a few classes). */
  termCaps?: Readonly<Record<string, number>>
}

export type PolicyId = 'standard' | 'fast' | 'light' | 'major-first' | 'goal'

export interface Policy {
  id: PolicyId
  /** Credit cap for fall/spring terms. */
  load: number
  /** Credits per summer term (0 = no summer). */
  summer: number
  majorFirst: boolean
}

export const POLICIES: Record<PolicyId, Policy> = {
  standard: { id: 'standard', load: 15, summer: 0, majorFirst: false },
  // official summer max is 14 (College of Science, Business); plans use 12: Mason Korea summer is one 5-week session
  fast: { id: 'fast', load: 18, summer: 12, majorFirst: false },
  light: { id: 'light', load: 12, summer: 0, majorFirst: false },
  'major-first': { id: 'major-first', load: 15, summer: 0, majorFirst: true },
  goal: { id: 'goal', load: 15, summer: 0, majorFirst: false },
}

const DEFAULT_CREDITS = 3
const MAX_TERMS = 24

/* ---------- 1. requirement slots ---------- */

/**
 * Courses that have already passed or are in progress. Tracks best letter grade (and whether it's an untyped
 * pass/transfer/in-progress) so prerequisite minGrade checks do not skip required retakes.
 */
function passedOrTaking(profile: AcademicProfile): Map<string, string | null> {
  const out = new Map<string, string | null>()
  for (const a of profile.attempts) {
    if (a.status === 'in_progress' || a.status === 'transfer' || a.status === 'test') {
      if (!out.has(a.code)) out.set(a.code, a.grade ?? 'TR')
    } else if (a.status === 'completed' && isPassingGrade(a.grade)) {
      const prev = out.get(a.code)
      if (prev === undefined || (gradePoints(a.grade) ?? 0) >= (gradePoints(prev) ?? 0)) out.set(a.code, a.grade)
    }
  }
  return out
}

function hasPrereqCourse(have: ReadonlyMap<string, string | null>, code: string, minGrade?: string): boolean {
  if (!have.has(code)) return false
  if (!minGrade) return true
  const g = have.get(code)
  if (g === null) return true
  return meetsMinGrade(g, minGrade)
}

/** Generic upper-level rules ("** 3~ to ** 6~") are covered by the 45-credit total, not by named slots. */
const isGenericLevelRule = (o: StillNeededOption): boolean => o.codes.length === 0 && o.patterns.length > 0 && o.patterns.every((p) => /^\*/.test(p.trim()))

function openBlocksWithMajor(blocks: readonly RequirementBlock[], inMajor = false, out: { b: RequirementBlock; major: boolean }[] = []) {
  for (const b of blocks) {
    const major = inMajor || b.kind === 'major'
    if (b.status !== 'complete') out.push({ b, major })
    openBlocksWithMajor(b.children, major, out)
  }
  return out
}

const levelOfPool = (o: StillNeededOption): number => {
  const digits = o.patterns.flatMap((p) => [...p.matchAll(/(\d)(?:XX|~|--)/gi)].map((m) => Number(m[1])))
  return digits.length > 0 ? Math.min(...digits) : 1
}

function exprCodes(e: PrereqExpr, out: string[] = []): string[] {
  if (typeof e === 'string') out.push(e)
  else if ('all' in e) for (const x of e.all) exprCodes(x, out)
  else if ('any' in e) for (const x of e.any) exprCodes(x, out)
  else out.push(e.code)
  return out
}

/** Codes a prerequisite expression still needs, given what the student has (first option of each "any"). */
function missingFor(e: PrereqExpr, have: ReadonlyMap<string, string | null>): string[] {
  if (typeof e === 'string') return hasPrereqCourse(have, e) ? [] : [e]
  if ('all' in e) return e.all.flatMap((x) => missingFor(x, have))
  if ('any' in e) {
    if (e.any.some((x) => missingFor(x, have).length === 0)) return []
    return e.any.length > 0 ? missingFor(e.any[0] as PrereqExpr, have) : []
  }
  return hasPrereqCourse(have, e.code, e.minGrade) ? [] : [e.code]
}

/**
 * Stellic prints a remaining-items badge on every block. A parent whose badge equals its smallest child's (and is
 * below their sum) is a "complete one of these" group (e.g. Extended Core with / without CDS 101 & 102, the ways to
 * meet Global Contexts). Code follows the branch closest to done; the other branches' own rules are skipped
 * (their sub-blocks are still visited, since printed audits do not show nesting reliably).
 */
const stem = (t: string): string =>
  t
    .toLowerCase()
    .replace(/[^a-z0-9& ]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.replace(/s$/, ''))
    .join(' ')

export function skippedAlternatives(blocks: readonly RequirementBlock[], out = new Set<RequirementBlock>()): Set<RequirementBlock> {
  for (const b of blocks) {
    // "Count courses only with transfer grades": a branch no current student plans for
    if (/transfer only/i.test(b.title)) out.add(b)
    // only children named after the parent are its branches ("Global Contexts" -> "Global Gateway Global Contexts");
    // printed audits nest unrelated sections (Literature under Global Contexts) and those must stay
    const phrase = stem(b.title)
    const kids = b.children.filter((k) => k.status !== 'complete' && k.remaining !== undefined && !/transfer only/i.test(k.title) && phrase.length > 0 && stem(k.title).includes(phrase))
    if (b.remaining !== undefined && b.remaining > 0 && kids.length >= 2) {
      const counts = kids.map((k) => k.remaining as number)
      const min = Math.min(...counts)
      const sum = counts.reduce((x, y) => x + y, 0)
      if (b.remaining === min && b.remaining < sum) {
        const pick = kids.find((k) => k.remaining === min)
        for (const k of kids) if (k !== pick) out.add(k)
      }
    }
    skippedAlternatives(b.children, out)
  }
  return out
}

/** Credits of a course as the audit prints it anywhere (1-credit labs, 4-credit calculus), else 3. */
export function auditCredits(profile: AcademicProfile, code: string): number {
  const walk = (bs: readonly RequirementBlock[]): number | undefined => {
    for (const b of bs) {
      const hit = b.courses.find((c) => c.code === code && c.credits > 0)
      if (hit) return hit.credits
      const deeper = walk(b.children)
      if (deeper !== undefined) return deeper
    }
    return undefined
  }
  // a course the audit lists but the student has not taken: "CDS 151 | Data Ethics … | 1 CREDITS"
  const listed = (bs: readonly RequirementBlock[]): number | undefined => {
    for (const b of bs) {
      for (const l of b.rawLines) {
        const m = l.startsWith(code + ' |') ? /\|\s*(\d+)\s*CREDITS/i.exec(l) : null
        if (m) return Number(m[1])
      }
      const deeper = listed(b.children)
      if (deeper !== undefined) return deeper
    }
    return undefined
  }
  return profile.attempts.find((a) => a.code === code && a.credits > 0)?.credits ?? walk(profile.requirements) ?? listed(profile.requirements) ?? DEFAULT_CREDITS
}

const bracket = (a: string): string => /\[([A-Z0-9]+)\]\s*$/.exec(a)?.[1] ?? a

/**
 * Mason Core attributes of courses the student registered for or is taking, so a registered ENGH 201 fills
 * Literature. From the audit itself ("CDS 302 | with attribute | Writing Intensive in Major [UWIM]") and the
 * catalog table in knowledge/attributes.
 */
export function courseAttributes(profile: AcademicProfile): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>()
  const add = (code: string, attr: string) => {
    if (!out.has(code)) out.set(code, new Set())
    out.get(code)!.add(attr)
  }
  for (const [code, attrs] of Object.entries(KNOWN_ATTRIBUTES)) for (const a of attrs) add(code, a)
  const walk = (bs: readonly RequirementBlock[]) => {
    for (const b of bs) {
      for (const o of b.rules.length ? b.rules : b.stillNeeded.options)
        if (o.codes.length > 0 && o.attributes.length > 0) for (const c of o.codes) for (const a of o.attributes) add(c, bracket(a))
      walk(b.children)
    }
  }
  walk(profile.requirements)
  return out
}

const fits = (code: string, o: StillNeededOption, attrs: Map<string, Set<string>>): boolean =>
  matchesOption(code, o) === true || o.attributes.some((a) => attrs.get(code)?.has(bracket(a)) ?? false)

export function requirementSlots(inp: Pick<ScheduleInput, 'profile' | 'prereqs' | 'programCodes' | 'lang'> & { constraints?: GoalConstraints }): Slot[] {
  const { profile, prereqs } = inp
  const registered = inp.constraints?.registered ?? []
  const skip = skippedAlternatives(profile.requirements)
  const attrs = courseAttributes(profile)
  const ko = inp.lang === 'ko'
  const have = passedOrTaking(profile)
  const inProgress = profile.attempts.filter((a) => a.status === 'in_progress')
  const slots: Slot[] = []
  const planned = new Set<string>(registered)
  let free = { low: 100, up: 300 }
  const freeCode = (upper: boolean) => (upper ? `FREE ${free.up++}` : `FREE ${free.low++}`)

  for (const { b, major } of openBlocksWithMajor(profile.requirements)) {
    // Stellic marks a block "in progress" when this term's courses complete it
    if (skip.has(b) || b.status === 'in_progress') continue
    const single = b.stillNeeded.options.length === 1
    for (const o of b.stillNeeded.options) {
      if (o.mode !== 'atLeast' || isGenericLevelRule(o)) continue
      const listed = new Set(b.courses.map((c) => c.code))
      let got = 0
      // rules print the full amount ("at least 24 credits"): courses the audit already applied here count toward it
      // (with one rule in the block, what the audit applied here counts even when only an attribute ties it to the rule)
      for (const c of b.courses) if (['taken', 'in_progress', 'registered', 'transfer'].includes(c.state) && (fits(c.code, o, attrs) || (single && matchesOption(c.code, o) !== false))) got += o.unit === 'courses' ? 1 : c.credits
      // courses already registered for the next term
      for (const r of registered) if (!listed.has(r) && fits(r, o, attrs)) got += o.unit === 'courses' ? 1 : auditCredits(profile, r)
      // in-progress courses the audit has not applied yet, and courses already chosen for another rule
      for (const a of inProgress) if (!listed.has(a.code) && fits(a.code, o, attrs)) got += o.unit === 'courses' ? 1 : a.credits
      // a course planned for another requirement block does not count here too (no double counting across blocks)
      for (const s of slots) if (s.satisfies.includes(b.title) && matchesOption(s.code, o) === true) got += o.unit === 'courses' ? 1 : s.credits
      let need = o.quantity - got
      if (need <= 0) continue
      // pool courses from program knowledge: courses that sit on a prerequisite chain (bottlenecks) first
      const onChain = (c: string) => (prereqs[c] ? 0 : 1)
      const pool = [...(inp.programCodes ?? [])].filter((c) => o.patterns.some((p) => matchesPattern(c, p) === true)).sort((a, b) => onChain(a) - onChain(b) || a.localeCompare(b))
      const candidates = [...o.codes, ...pool].filter((c, i, a) => a.indexOf(c) === i && !have.has(c) && !planned.has(c))
      for (const code of candidates) {
        if (need <= 0) break
        planned.add(code)
        const cr = auditCredits(profile, code)
        slots.push({ code, credits: cr, satisfies: [b.title], kind: o.codes.includes(code) ? 'named' : 'pool', major, note: '' })
        need -= o.unit === 'courses' ? 1 : cr
      }
      // what code cannot pick (attribute rules, pools without known courses): an open slot the student fills in
      const what = [...o.patterns, ...o.attributes].join(', ') || b.title
      while (need > 0) {
        const upper = levelOfPool(o) >= 3
        slots.push({ code: freeCode(upper), credits: DEFAULT_CREDITS, satisfies: [b.title], kind: 'open', major, rule: o, note: ko ? `${b.title}: ${what} 중 1과목 (직접 선택)` : `${b.title}: one course from ${what} (your choice)` })
        need -= o.unit === 'courses' ? 1 : DEFAULT_CREDITS
      }
    }
  }

  // attribute checks overlay other requirements (Writing Intensive: CDS 302 is both a major course and the WI
  // course): an open slot goes when a named course already in the plan carries the attribute or the code
  const named = () => [...registered, ...slots.filter((x) => x.kind === 'named' || x.kind === 'pool').map((x) => x.code)]
  // one planned course fills one open slot per rule (two slots of one rule need two courses)
  const used = new Map<StillNeededOption, Set<string>>()
  for (const sl of [...slots]) {
    const o = sl.rule
    if (sl.kind !== 'open' || !o) continue
    const taken = used.get(o) ?? new Set<string>()
    const hit = named().find((c) => !taken.has(c) && fits(c, o, attrs))
    if (!hit) continue
    used.set(o, taken.add(hit))
    slots.splice(slots.indexOf(sl), 1)
  }

  // prerequisites that neither the record nor the plan covers yet
  for (let round = 0; round < 4; round++) {
    let grew = false
    const withPlanned = new Map(have)
    for (const p of planned) if (!withPlanned.has(p)) withPlanned.set(p, 'C')
    for (const s of [...slots]) {
      const e = prereqs[s.code]
      if (!e) continue
      for (const m of missingFor(e, withPlanned)) {
        if (planned.has(m)) continue
        // skip only if `have` holds `m` with a passing grade that also meets this prerequisite's minGrade
        if (missingFor(e, have).every((req) => req !== m) && have.has(m)) continue
        planned.add(m)
        withPlanned.set(m, 'C')
        slots.push({ code: m, credits: auditCredits(profile, m), satisfies: [], kind: 'prereq', major: s.major, note: ko ? `${s.code}의 선수과목` : `prerequisite for ${s.code}` })
        grew = true
      }
    }
    if (!grew) break
  }

  // credit totals: upper-level first, then free electives up to 120
  const base = validatePlan(profile, [], { prereqs })
  const regCredits = registered.reduce((n, r) => n + auditCredits(profile, r), 0)
  const regUpper = registered.filter(isUpperLevel).reduce((n, r) => n + auditCredits(profile, r), 0)
  let total = base.projectedTotalCredits + regCredits + slots.reduce((n, s) => n + s.credits, 0)
  let upper = base.projectedUpperCredits + regUpper + slots.filter((s) => isUpperLevel(s.code) || /^FREE 3/.test(s.code)).reduce((n, s) => n + s.credits, 0)
  while (upper < 45) {
    slots.push({ code: freeCode(true), credits: DEFAULT_CREDITS, satisfies: [], kind: 'upper', major: false, note: ko ? '300·400 단위 선택 과목' : 'upper-level elective' })
    upper += DEFAULT_CREDITS
    total += DEFAULT_CREDITS
  }
  while (total < 120) {
    slots.push({ code: freeCode(false), credits: DEFAULT_CREDITS, satisfies: [], kind: 'free', major: false, note: ko ? '자유 선택 과목' : 'free elective' })
    total += DEFAULT_CREDITS
  }
  return slots
}

/* ---------- 2. scheduling ---------- */

/** Number of slots that (transitively) wait on this code: longer chains go first. */
function downstream(slots: readonly Slot[], prereqs: PrereqMap): Map<string, number> {
  const codes = new Set(slots.map((s) => s.code))
  const children = new Map<string, string[]>()
  for (const s of slots) {
    const e = prereqs[s.code]
    if (!e) continue
    for (const p of exprCodes(e)) if (codes.has(p)) children.set(p, [...(children.get(p) ?? []), s.code])
  }
  const memo = new Map<string, number>()
  const depth = (c: string, seen: Set<string>): number => {
    if (memo.has(c)) return memo.get(c) as number
    if (seen.has(c)) return 0
    seen.add(c)
    const d = Math.max(0, ...(children.get(c) ?? []).map((k) => 1 + depth(k, seen)))
    memo.set(c, d)
    return d
  }
  for (const c of codes) depth(c, new Set())
  return memo
}

function satisfied(e: PrereqExpr, have: ReadonlyMap<string, string | null>, sameTerm: ReadonlySet<string>): boolean {
  if (typeof e === 'string') return hasPrereqCourse(have, e)
  if ('all' in e) return e.all.every((x) => satisfied(x, have, sameTerm))
  if ('any' in e) return e.any.some((x) => satisfied(x, have, sameTerm))
  return hasPrereqCourse(have, e.code, e.minGrade) || (e.coreq === true && sameTerm.has(e.code))
}

const KIND_RANK: Record<Slot['kind'], number> = { prereq: 0, named: 1, pool: 2, open: 3, upper: 4, free: 5 }

export function schedule(inp: ScheduleInput, policy: Policy, slots: readonly Slot[] = requirementSlots(inp)): StrategySemester[] {
  const c = inp.constraints
  // a stated per-term load is a ceiling for every plan (the goal plan uses it exactly)
  const stated = c.perTermCredits ? Math.max(6, Math.min(18, c.perTermCredits)) : undefined
  const load = stated === undefined ? policy.load : policy.id === 'goal' ? stated : Math.min(policy.load, stated)
  const depth = downstream(slots, inp.prereqs)
  const order = [...slots].sort(
    (a, b) =>
      (depth.get(b.code) ?? 0) - (depth.get(a.code) ?? 0) ||
      (policy.majorFirst ? Number(b.major) - Number(a.major) : 0) ||
      KIND_RANK[a.kind] - KIND_RANK[b.kind] ||
      // lower-level free credits before upper-level ones keeps early terms realistic
      a.code.localeCompare(b.code),
  )
  const have = passedOrTaking(inp.profile)
  const left = [...order]
  const pinned = [...(c.registered ?? [])]
  const semesters: StrategySemester[] = []
  // asking to go to Fairfax for some terms only makes sense for a Mason Korea student: the other terms are Songdo,
  // even when the record's campus field says Fairfax (transcripts often show the main campus)
  const wantsFairfaxLater = c.lastN?.campus === 'Fairfax' || c.fairfaxTerms.length > 0
  const home: RuleCampus = wantsFairfaxLater ? 'Songdo' : inp.studentCampus ?? 'Fairfax'
  let t = parseTerm(inp.startTerm)
  for (let i = 0; t && (left.length > 0 || pinned.length > 0) && i < MAX_TERMS; i++, t = nextTerm(t, { includeSummer: true })) {
    const term = formatTerm(t)
    const summer = t.season === 'Summer'
    if (c.leaveTerms.includes(term)) {
      if (!summer) semesters.push({ term, campus: 'None', kind: 'leave', courses: [] })
      continue
    }
    const cap = Math.min(summer ? policy.summer : load, inp.termCaps?.[term] ?? Infinity)
    if (cap <= 0) continue
    // no summer classes right before or after a leave term (military service, leave of absence)
    if (summer) {
      const prev = formatTerm({ season: 'Spring', year: t.year })
      const next = formatTerm({ season: 'Fall', year: t.year })
      if (c.leaveTerms.includes(prev) || c.leaveTerms.includes(next)) continue
    }
    const taken: StrategyCourse[] = []
    const sameTerm = new Set<string>()
    let credits = 0
    if (pinned.length > 0 && !summer) {
      for (const code of pinned.splice(0)) {
        const cr = auditCredits(inp.profile, code)
        taken.push({ code, credits: cr, why: inp.lang === 'ko' ? '이미 등록한 과목' : 'already registered', satisfies: [] })
        sameTerm.add(code)
        credits += cr
      }
    }
    for (const s of [...left]) {
      if (credits + s.credits > cap) continue
      const e = inp.prereqs[s.code]
      if (e && !satisfied(e, have, sameTerm)) continue
      taken.push({ code: s.code, credits: s.credits, why: s.note, satisfies: s.satisfies, ...(s.kind === 'open' || s.kind === 'upper' || s.kind === 'free' ? { source: 'code-fill' as const } : {}) })
      sameTerm.add(s.code)
      credits += s.credits
      left.splice(left.indexOf(s), 1)
    }
    if (taken.length === 0) {
      // every remaining slot waits on a prerequisite that cannot be met: place the next one anyway (flagged by validation)
      if (!summer && left[0]) {
        const s = left.shift() as Slot
        taken.push({ code: s.code, credits: s.credits, why: s.note, satisfies: s.satisfies })
      } else continue
    }
    for (const x of taken) have.set(x.code, 'C')
    const campus: StrategySemester['campus'] = c.fairfaxTerms.includes(term) ? 'Fairfax' : home
    semesters.push({ term, campus, kind: summer ? 'summer' : 'study', courses: taken })
  }
  return applyLastN(mergeShortTail(semesters, policy, inp.prereqs, stated ?? 18, inp.termCaps), c)
}

/**
 * A last term with only a course or two (<= 6 cr) costs a whole semester. For policies at 15+ credits, spread those
 * courses into earlier regular terms that still have room under 18 credits, if none of them has prerequisites.
 */
function mergeShortTail(rows: StrategySemester[], policy: Policy, prereqs: PrereqMap, cap: number, termCaps: Readonly<Record<string, number>> = {}): StrategySemester[] {
  if (policy.load < 15 && !(policy.id === 'goal')) return rows
  const study = rows.map((m, i) => ({ m, i })).filter(({ m }) => m.courses.length > 0)
  const last = study.at(-1)
  if (!last || last.m.kind !== 'study') return rows
  const tail = last.m.courses
  const tailCredits = tail.reduce((n, x) => n + x.credits, 0)
  if (tailCredits > 6 || tail.some((x) => prereqs[x.code])) return rows
  const out = rows.map((m) => ({ ...m, courses: [...m.courses] }))
  const room = study.slice(0, -1).filter(({ m }) => m.kind === 'study').reverse()
  const left = [...tail]
  for (const { i } of room) {
    const m = out[i] as StrategySemester
    const limit = Math.min(cap, termCaps[m.term] ?? Infinity)
    while (left.length > 0 && m.courses.reduce((n, x) => n + x.credits, 0) + (left[0] as StrategyCourse).credits <= limit) m.courses.push(left.shift() as StrategyCourse)
  }
  if (left.length > 0) return rows
  out.splice(last.i, 1)
  // trailing leave terms after the new last study term mean nothing
  while (out.length > 0 && (out.at(-1) as StrategySemester).courses.length === 0) out.pop()
  return out
}

/**
 * "Last N regular study terms on campus X": set them after the graduation term is known. Terms the student named
 * for that campus win when the plan reaches them; a summer after those last terms is on the same campus.
 */
function applyLastN(rows: StrategySemester[], c: GoalConstraints): StrategySemester[] {
  const rule = c.lastN
  if (!rule) return rows
  if (rows.filter((m) => m.kind === 'study' && m.campus === rule.campus).length >= rule.n) return rows
  let n = rule.n
  const out = [...rows]
  for (let i = out.length - 1; i >= 0 && n > 0; i--) {
    const m = out[i] as StrategySemester
    if (m.kind === 'leave' || m.courses.length === 0) continue
    out[i] = { ...m, campus: rule.campus }
    if (m.kind === 'study') n--
  }
  return out
}

/* ---------- 3. candidates ---------- */

export interface Metrics {
  graduationTerm: string
  terms: number
  summers: number
  maxLoad: number
  openCredits: number
}

export function metricsOf(semesters: readonly StrategySemester[]): Metrics {
  const study = semesters.filter((m) => m.courses.length > 0)
  const credits = (m: StrategySemester) => m.courses.reduce((n, x) => n + x.credits, 0)
  return {
    graduationTerm: study.at(-1)?.term ?? '',
    terms: study.length,
    summers: study.filter((m) => m.kind === 'summer').length,
    maxLoad: Math.max(0, ...study.filter((m) => m.kind !== 'summer').map(credits)),
    openCredits: study.flatMap((m) => m.courses).filter((x) => x.source === 'code-fill').reduce((n, x) => n + x.credits, 0),
  }
}

const NAMES: Record<PolicyId, { ko: [string, string]; en: [string, string] }> = {
  standard: { ko: ['표준 속도', '학기당 15학점, 여름학기 없이 졸업'], en: ['Steady pace', '15 credits a term, no summer'] },
  fast: { ko: ['빠른 졸업', '학기당 최대 18학점과 여름학기로 졸업을 당김'], en: ['Graduate sooner', 'Up to 18 credits and summer terms'] },
  light: { ko: ['가벼운 부담', '학기당 12학점, 성적·병행 활동에 여유'], en: ['Lighter load', '12 credits a term, room for grades and other work'] },
  'major-first': { ko: ['전공 먼저', '전공 요건을 앞 학기에 몰아 일찍 끝냄'], en: ['Major first', 'Front-loads major requirements'] },
  goal: { ko: ['내 목표 맞춤', '말한 학점 선호를 그대로 반영'], en: ['Your stated pace', 'Uses the credit load you asked for'] },
}

const signature = (rows: readonly StrategySemester[]): string => rows.map((m) => `${m.term}:${m.courses.length}:${m.kind}`).join('|')
const majorSignature = (rows: readonly StrategySemester[]): string => rows.map((m) => m.courses.filter((x) => !x.source).map((x) => x.code).sort().join(',')).join('|')

export interface Candidate {
  policy: PolicyId
  strategy: Strategy
  metrics: Metrics
}

/** 3-5 different plans. Policies whose plan matches an earlier one (same terms and same course placement) are dropped. */
export function candidates(inp: ScheduleInput, max = 5): Candidate[] {
  const slots = requirementSlots(inp)
  const ids: PolicyId[] = inp.constraints.perTermCredits ? ['goal', 'fast', 'light', 'major-first', 'standard'] : ['standard', 'fast', 'light', 'major-first']
  const out: Candidate[] = []
  const seen = new Set<string>()
  const lang = inp.lang
  const assumption: Claim = { text: lang === 'ko' ? '모든 과목이 매 학기 열린다고 가정했어요. 개설 여부는 확인이 필요해요.' : 'Assumes every course is offered every term. Check the schedule.', basis: 'assumption' }
  const heavySummerNote: Claim = {
    text:
      lang === 'ko'
        ? '여름학기 9~12학점은 5주 단기 세션 기준 부담이 크고 개설 과목이 제한적이에요. (GMU 공식 여름 상한 14학점, 12학점 초과는 Academic Advisor 확인 필요)'
        : 'Taking 9-12 credits in a 5-week summer session is intensive and offerings are limited (GMU official summer max is 14 credits; confirm above 12 with your academic advisor).',
    basis: 'confirm',
  }
  for (const id of ids) {
    const rows = schedule(inp, POLICIES[id], slots)
    const key = `${signature(rows)}#${majorSignature(rows)}`
    if (seen.has(key)) continue
    seen.add(key)
    const metrics = metricsOf(rows)
    const [name, thesis] = NAMES[id][lang]
    const heavySummer = rows.some((m) => m.kind === 'summer' && m.courses.reduce((n, x) => n + x.credits, 0) > 6)
    const risks: Claim[] = heavySummer ? [heavySummerNote, assumption] : [assumption]
    out.push({
      policy: id,
      metrics,
      strategy: { id: `s${out.length + 1}`, name, thesis, semesters: rows, pros: [], cons: [], risks, graduationTermClaim: metrics.graduationTerm },
    })
    if (out.length >= max) break
  }
  return out.sort((a, b) => compareTerms(a.metrics.graduationTerm, b.metrics.graduationTerm))
}

/** Next study term from the student's record (re-exported for the v2 pipeline). */
export const standingOf = computeStanding
