import { computeStanding, courseNumber, isUpperLevel, validatePlan, type PrereqExpr, type PrereqMap } from '../lib/engine.ts'
import { gradePoints, isPassingGrade, meetsMinGrade } from '../lib/grades.ts'
import { matchesOption, matchesPattern } from '../lib/match.ts'
import { compareTerms, formatTerm, nextTerm, parseTerm } from '../lib/terms.ts'
import { KNOWN_ATTRIBUTES } from '../knowledge/attributes.ts'
import type { AcademicProfile, RequirementBlock, StillNeededOption } from '../lib/types.ts'
import type { GoalConstraints, RuleCampus } from '../ai/constraints.ts'
import type { Claim, Strategy, StrategyCourse, StrategySemester } from '../ai/schema.ts'
import { coreCat, MAJOR_ONLY, MASON_CORE, pickCore, recentlyAtSongdo } from './masonCore.ts'
import { FAIRFAX_FLAT_TUITION_MAX_CREDITS, FLAT_TUITION_MAX_CREDITS, FLAT_TUITION_MIN_CREDITS } from './tuitionBands.ts'

const summerTerm = (term: string): boolean => /^Summer\b/.test(term)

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
  /** Mason Core open slot filled with a real course from the official list: other courses the student can take instead. */
  alts?: string[]
}

/** Plan course for a slot: open slots are marked "code-fill", Mason Core picks "core-pick" with their alternatives. */
const courseOf = (s: Slot): StrategyCourse => ({
  code: s.code,
  credits: s.credits,
  why: s.note,
  satisfies: s.satisfies,
  ...(s.alts ? { source: 'core-pick' as const, alts: s.alts } : s.kind === 'open' || s.kind === 'upper' || s.kind === 'free' ? { source: 'code-fill' as const } : {}),
})

export interface ScheduleInput {
  profile: AcademicProfile
  constraints: GoalConstraints
  prereqs: PrereqMap
  /** Recommended prerequisites: a course goes after them when they are also planned (CDS 492 after CDS 230). */
  orderAfter?: PrereqMap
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
  // parseAudit stores untaken listed courses in block.rules[].text / stillNeeded.options[].text (and/or rawLines)
  const listed = (bs: readonly RequirementBlock[]): number | undefined => {
    for (const b of bs) {
      const lines = [...b.rawLines, ...b.rules.map((r) => r.text), ...b.stillNeeded.options.map((o) => o.text)]
      for (const l of lines) {
        const m = l.startsWith(code + ' |') ? /\|\s*(\d+(?:\.\d+)?)\s*CREDITS?/i.exec(l) : null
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

const isApexRule = (title: string, o: StillNeededOption): boolean =>
  /mason\s*apex/i.test(title) || o.attributes.some((a) => bracket(a) === 'UAPX')

function openSlotNote(title: string, o: StillNeededOption, credits: number, ko: boolean): string {
  if (isApexRule(title, o)) {
    return ko ? `Mason Apex · ${credits}학점 (승인 과목 확인 필요)` : `Mason Apex · ${credits} cr (confirm approved course)`
  }
  if (/science or engineering/i.test(title)) {
    return ko ? `Science or Engineering (해당 과목인지 확인)` : `Science or Engineering · ${credits} cr (confirm attribute)`
  }
  if (/global context/i.test(title) || o.attributes.some((a) => bracket(a) === 'UGCX')) {
    return ko ? `Global Contexts` : `Global Contexts · ${credits} cr (course TBD)`
  }
  if (/^arts$/i.test(title.trim()) || o.attributes.some((a) => bracket(a) === 'UFA')) {
    return ko ? `Arts` : `Arts · ${credits} cr (course TBD)`
  }
  return ko ? `${title}` : `${title} · ${credits} cr (course TBD)`
}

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

const coreGroup = (s: Slot): string[] => [...new Set((s.rule?.attributes ?? []).map((a) => coreCat(bracket(a))).filter((x): x is string => !!x))]

/**
 * Open Mason Core slots get a real course from the official catalog list (knowledge/masonCore.json), never a made-up one.
 *  1. One course for two requirements first (e.g. ENGH 270 = Arts + Global Contexts). The catalog allows at most two
 *     such courses (six credits); the freed slot becomes a free elective when the 120 total is counted.
 *  2. Every other slot: the best course of its category, with 2-3 alternatives.
 * A slot whose list has no suitable course stays open and says why.
 */
function pickCoreCourses(slots: Slot[], o: { exclude: ReadonlySet<string>; prefer: ReadonlySet<string>; ko: boolean }): void {
  const exclude = new Set(o.exclude)
  const isOpen = (s: Slot) => s.kind === 'open' && /^FREE /.test(s.code) && slots.includes(s) && coreGroup(s).length > 0
  const upper = (s: Slot) => /^FREE [34]/.test(s.code)
  const apply = (s: Slot, p: { code: string; alts: string[] }, also: string[] = []) => {
    exclude.add(p.code)
    s.code = p.code
    s.alts = p.alts
    s.satisfies = [...new Set([...s.satisfies, ...also])]
    const both = s.satisfies.join(' + ')
    s.note = also.length ? (o.ko ? `${both} · 한 과목으로 두 요건 (최대 2과목 가능)` : `${both} · one course, two requirements (max two such courses)`) : both
  }
  let doubled = 0
  for (const a of slots.filter(isOpen)) {
    if (doubled >= 2) break
    if (!isOpen(a) || upper(a) || a.major || coreGroup(a).some((x) => MAJOR_ONLY.has(x))) continue
    for (const b of slots.filter(isOpen)) {
      if (b === a || upper(b) || b.major || b.credits !== a.credits || b.satisfies[0] === a.satisfies[0] || coreGroup(b).some((x) => MAJOR_ONLY.has(x))) continue
      const p = pickCore([coreGroup(a), coreGroup(b)], { upper: false, credits: a.credits, exclude, prefer: o.prefer })
      if (!p) continue
      apply(a, p, b.satisfies)
      slots.splice(slots.indexOf(b), 1)
      doubled++
      break
    }
  }
  for (const s of slots.filter(isOpen)) {
    const p = pickCore([coreGroup(s)], { upper: upper(s), credits: s.credits, exclude, prefer: o.prefer })
    if (p) apply(s, p)
    // Apex / WI with no course named by the program keep their "confirm the approved course" note
    else if (!coreGroup(s).some((x) => MAJOR_ONLY.has(x))) s.note = o.ko ? `${s.satisfies[0] ?? ''} · 공식 목록에 맞는 과목이 없어 비워 뒀어요 (Advisor 확인)` : `${s.satisfies[0] ?? ''} · no matching course on the official list (ask your advisor)`
  }
}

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
      while (need > 0) {
        const upper = levelOfPool(o) >= 3 || isApexRule(b.title, o)
        slots.push({ code: freeCode(upper), credits: DEFAULT_CREDITS, satisfies: [b.title], kind: 'open', major, rule: o, note: openSlotNote(b.title, o, DEFAULT_CREDITS, ko) })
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

  const waitlisted = inp.constraints?.waitlisted ?? []
  pickCoreCourses(slots, { exclude: new Set([...have.keys(), ...planned, ...waitlisted]), prefer: inp.programCodes ?? new Set(), ko })

  // prerequisites that neither the record nor the plan covers yet
  for (let round = 0; round < 4; round++) {
    let grew = false
    const withPlanned = new Map(have)
    for (const p of planned) if (!withPlanned.has(p)) withPlanned.set(p, 'C')
    // Mason Core picks already in a slot also count (ENGH 201 covers "any literature course" before ENGH 302)
    for (const s of slots) if (!withPlanned.has(s.code)) withPlanned.set(s.code, 'C')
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
    slots.push({ code: freeCode(true), credits: DEFAULT_CREDITS, satisfies: [], kind: 'upper', major: false, note: ko ? '300번대 이상 선택 과목' : 'upper-level elective' })
    upper += DEFAULT_CREDITS
    total += DEFAULT_CREDITS
  }
  while (total < 120) {
    slots.push({ code: freeCode(false), credits: DEFAULT_CREDITS, satisfies: [], kind: 'free', major: false, note: ko ? '자유 선택 과목' : 'free elective' })
    total += DEFAULT_CREDITS
  }
  pickUpperElectives(slots, { have, prereqs, prefer: inp.programCodes ?? new Set(), registered: [...registered, ...waitlisted], profile, ko })
  return slots
}

/**
 * Upper-level elective slots get a real course when one can be checked, otherwise they stay open:
 *  1. courses the program names (e.g. STAT 350, CDS 411) whose prerequisite chain is known and already in the record
 *     or the plan
 *  2. 300/400-level Mason Core courses with no required prerequisite or major limit that Songdo has actually run
 *     (official section list)
 * Each pick is "suggested, you can change it" with alternatives that are not in the plan.
 */
function pickUpperElectives(
  slots: Slot[],
  o: { have: ReadonlyMap<string, string | null>; prereqs: PrereqMap; prefer: ReadonlySet<string>; registered: readonly string[]; profile: AcademicProfile; ko: boolean },
): void {
  const open = slots.filter((s) => s.kind === 'upper' && /^FREE [34]/.test(s.code))
  if (!open.length) return
  const inPlan = new Set([...o.have.keys(), ...o.registered, ...slots.map((s) => s.code)])
  const withPlan = new Map(o.have)
  for (const c of inPlan) if (!withPlan.has(c)) withPlan.set(c, 'C')
  const lv = (c: string) => courseNumber(c)
  const major = [...o.prefer]
    .filter((c) => lv(c) >= 300 && lv(c) < 500 && !inPlan.has(c) && o.prereqs[c] !== undefined && missingFor(o.prereqs[c] as PrereqExpr, withPlan).length === 0 && auditCredits(o.profile, c) === DEFAULT_CREDITS)
    .sort()
  const core = MASON_CORE.filter((c) => lv(c.code) >= 300 && lv(c.code) < 500 && c.credits === DEFAULT_CREDITS && !c.flags.some((f) => f === 'pre' || f === 'major' || f === 'class') && recentlyAtSongdo(c.code) && !inPlan.has(c.code) && !major.includes(c.code)).map((c) => c.code)
  const pool = [...major, ...core]
  const picks = pool.slice(0, open.length)
  const rest = pool.slice(open.length)
  open.forEach((s, i) => {
    const code = picks[i]
    if (!code) return
    s.code = code
    s.alts = rest.length ? [0, 1, 2].map((k) => rest[(i * 2 + k) % rest.length] as string).filter((x, j, a) => a.indexOf(x) === j) : []
    s.note = major.includes(code) ? (o.ko ? '300번대 이상 선택 · 전공 관련' : 'upper-level elective · major-related') : o.ko ? '300번대 이상 선택 · 선수과목 없음' : 'upper-level elective · no prerequisite'
  })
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

/** Recommended prerequisites only bind when the plan holds them: courses neither taken nor planned count as met. */
function softSatisfied(e: PrereqExpr | undefined, have: ReadonlyMap<string, string | null>, planned: ReadonlySet<string>): boolean {
  if (!e) return true
  const aug = new Map(have)
  for (const c of exprCodes(e)) if (!aug.has(c) && !planned.has(c)) aug.set(c, 'A')
  return satisfied(e, aug, new Set())
}

const KIND_RANK: Record<Slot['kind'], number> = { prereq: 0, named: 1, pool: 2, open: 3, upper: 4, free: 5 }

function interleave<T>(a: readonly T[], b: readonly T[]): T[] {
  const out: T[] = []
  const n = Math.max(a.length, b.length)
  for (let i = 0; i < n; i++) {
    if (i < a.length) out.push(a[i] as T)
    if (i < b.length) out.push(b[i] as T)
  }
  return out
}

function slotLevel(s: Slot): number {
  if (s.kind === 'open') {
    if (s.rule && isApexRule(s.satisfies[0] ?? '', s.rule)) return 400
    return isUpperLevel(s.code) ? 300 : 150
  }
  if (s.kind === 'upper') return 350
  if (s.kind === 'free') return 100
  return courseNumber(s.code) || 100
}

/**
 * Orders slots into realistic term phases:
 *  - `majorFirst`: front-loads prerequisites and major courses ahead of Mason Core / electives.
 *  - Balanced (`standard`, `fast`, `light`, `goal`): places prerequisite bottlenecks and 100/200 courses
 *    interleaved with lower-level Mason Core first, then 300-level courses, and leaves 400-level major
 *    courses, Mason Apex, and upper-level electives for later regular terms (including Fairfax).
 */
function orderSlots(slots: readonly Slot[], depth: ReadonlyMap<string, number>, policy: Policy): Slot[] {
  if (policy.majorFirst) {
    return [...slots].sort(
      (a, b) =>
        (depth.get(b.code) ?? 0) - (depth.get(a.code) ?? 0) ||
        Number(b.major) - Number(a.major) ||
        // electives go low level first: 300-level fills early and 100-level ones in the senior terms look wrong
        (!a.major && !b.major ? slotLevel(a) - slotLevel(b) : 0) ||
        KIND_RANK[a.kind] - KIND_RANK[b.kind] ||
        slotLevel(a) - slotLevel(b) ||
        a.code.localeCompare(b.code),
    )
  }

  const byLevel = (a: Slot, b: Slot) => slotLevel(a) - slotLevel(b) || KIND_RANK[a.kind] - KIND_RANK[b.kind] || a.code.localeCompare(b.code)
  const bottlenecks = slots
    .filter((s) => (depth.get(s.code) ?? 0) > 0 || s.kind === 'prereq')
    .sort((a, b) => (depth.get(b.code) ?? 0) - (depth.get(a.code) ?? 0) || byLevel(a, b))

  const rest = slots.filter((s) => !bottlenecks.includes(s))
  const earlyConcrete = rest.filter((s) => (s.kind === 'named' || s.kind === 'pool') && slotLevel(s) < 300).sort(byLevel)
  const earlyOpen = rest.filter((s) => s.kind === 'open' && slotLevel(s) < 300).sort((a, b) => a.code.localeCompare(b.code))

  const midConcrete = rest.filter((s) => (s.kind === 'named' || s.kind === 'pool') && slotLevel(s) >= 300 && slotLevel(s) < 400).sort(byLevel)
  const midOpen = rest.filter((s) => s.kind === 'open' && slotLevel(s) >= 300 && slotLevel(s) < 400).sort((a, b) => a.code.localeCompare(b.code))

  const lateConcrete = rest.filter((s) => (s.kind === 'named' || s.kind === 'pool') && slotLevel(s) >= 400).sort(byLevel)
  const lateOpen = rest.filter((s) => s.kind === 'open' && slotLevel(s) >= 400).sort((a, b) => a.code.localeCompare(b.code))

  const uppers = rest.filter((s) => s.kind === 'upper').sort((a, b) => a.code.localeCompare(b.code))
  const frees = rest.filter((s) => s.kind === 'free').sort((a, b) => a.code.localeCompare(b.code))
  const midUpperCount = Math.floor(uppers.length / 3)
  const midUppers = uppers.slice(0, midUpperCount)
  const lateUppers = uppers.slice(midUpperCount)

  // Place lower-level free electives before the final senior/Fairfax 400+ & Apex terms so the last terms focus on upper-division & capstone work.
  const midFill = [...frees, ...midUppers]
  // Put lateConcrete (e.g., CDS 403/411) across the transition terms and Mason Apex at the end with late upper electives.
  const lateSequence = [...lateConcrete, ...lateUppers.slice(0, Math.ceil(lateUppers.length / 2)), ...lateOpen, ...lateUppers.slice(Math.ceil(lateUppers.length / 2))]

  return [
    ...bottlenecks,
    ...interleave(earlyConcrete, earlyOpen),
    ...interleave([...midConcrete, ...midOpen], midFill),
    ...lateSequence,
  ]
}

export function schedule(inp: ScheduleInput, policy: Policy, slots: readonly Slot[] = requirementSlots(inp)): StrategySemester[] {
  const c = inp.constraints
  // a stated per-term load is a ceiling for every plan (the goal plan uses it exactly)
  const stated = c.perTermCredits ? Math.max(6, Math.min(18, c.perTermCredits)) : undefined
  const load = stated === undefined ? policy.load : policy.id === 'goal' ? stated : Math.min(policy.load, stated)
  const depth = downstream(slots, inp.prereqs)
  const order = orderSlots(slots, depth, policy)
  const have = passedOrTaking(inp.profile)
  const left = [...order]
  const planCodes = new Set([...order.map((x) => x.code), ...(c.registered ?? [])])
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
      if (!softSatisfied(inp.orderAfter?.[s.code], have, planCodes)) continue
      taken.push(courseOf(s))
      sameTerm.add(s.code)
      credits += s.credits
      left.splice(left.indexOf(s), 1)
    }
    // Avoid an unnecessary non-final 10-credit part-time term when a 1-credit course (e.g. CDS 151) sits in a 12-cr policy
    if (!summer && cap >= 12 && credits > 0 && credits < 12 && left.length > 0) {
      const oneIdx = taken.findIndex((x) => x.credits === 1 && !c.registered?.includes(x.code))
      if (oneIdx >= 0) {
        const swap = left.find((s) => {
          if (s.credits <= 1 || credits - 1 + s.credits > cap || credits - 1 + s.credits < 12) return false
          const e = inp.prereqs[s.code]
          return !e || satisfied(e, have, sameTerm)
        })
        if (swap) {
          const [putBack] = taken.splice(oneIdx, 1)
          if (putBack) {
            sameTerm.delete(putBack.code)
            credits -= putBack.credits
            left.unshift({ code: putBack.code, credits: putBack.credits, satisfies: putBack.satisfies, kind: 'named', major: true, note: putBack.why })
          }
          taken.push(courseOf(swap))
          sameTerm.add(swap.code)
          credits += swap.credits
          left.splice(left.indexOf(swap), 1)
        }
      }
    }
    // registered courses can leave a 12-credit-cap term at 10-11 (part-time: visa, scholarship, full-time status):
    // add one more course, staying within 15
    if (!summer && cap >= 12 && credits > 0 && credits < 12 && left.length > 0) {
      for (const s of [...left]) {
        if (credits >= 12) break
        if (credits + s.credits > Math.min(15, inp.termCaps?.[term] ?? Infinity)) continue
        const e = inp.prereqs[s.code]
        if (e && !satisfied(e, have, sameTerm)) continue
        if (!softSatisfied(inp.orderAfter?.[s.code], have, planCodes)) continue
        taken.push(courseOf(s))
        sameTerm.add(s.code)
        credits += s.credits
        left.splice(left.indexOf(s), 1)
      }
    }
    if (taken.length === 0) {
      // every remaining slot waits on a prerequisite that cannot be met: place the next one anyway (flagged by validation)
      if (!summer && left[0]) {
        const s = left.shift() as Slot
        taken.push(courseOf(s))
      } else continue
    }
    for (const x of taken) have.set(x.code, 'C')
    const campus: StrategySemester['campus'] = c.fairfaxTerms.includes(term) ? 'Fairfax' : home
    semesters.push({ term, campus, kind: summer ? 'summer' : 'study', courses: taken })
  }
  const named = [...c.fairfaxTerms].filter((x) => !summerTerm(x)).sort(compareTerms)
  const fairfaxPair: [string, string] | undefined = wantsFairfaxLater && named.length >= 2 ? [named[0] as string, named[1] as string] : undefined
  return mixLastTwo(applyLastN(fitTuitionBands(semesters, { c, prereqs: inp.prereqs, ...(inp.orderAfter ? { orderAfter: inp.orderAfter } : {}), have: passedOrTaking(inp.profile), stated, termCaps: inp.termCaps ?? {}, ...(fairfaxPair ? { fairfaxPair } : {}) }), c), inp.prereqs)
}

/**
 * Neither of the last two terms should be lower-level electives only (a counselor reads that as filler at the end):
 * swap a code-filled 100-level elective with an upper-level elective of the same credits from the other term.
 */
function mixLastTwo(rows: StrategySemester[], prereqs: PrereqMap): StrategySemester[] {
  const study = rows.filter((m) => m.courses.length > 0 && (m.kind === 'study' || m.kind === 'summer'))
  const [a, b] = study.slice(-2)
  if (!a || !b) return rows
  const lowOnly = (m: StrategySemester) => m.courses.every((x) => courseNumber(x.code) < 200)
  const upperFill = (m: StrategySemester) => m.courses.filter((x) => (x.source === 'code-fill' && /^FREE [34]/.test(x.code)) || (x.source === 'core-pick' && courseNumber(x.code) >= 300 && !prereqs[x.code]))
  for (const [low, high] of [[a, b], [b, a]] as const) {
    if (!lowOnly(low) || upperFill(high).length < 2) continue
    for (const u of upperFill(high)) {
      const l = low.courses.find((x) => x.source === 'code-fill' && x.credits === u.credits)
      if (!l) continue
      low.courses.splice(low.courses.indexOf(l), 1, u)
      high.courses.splice(high.courses.indexOf(u), 1, l)
      break
    }
  }
  return rows
}

/** Courses code chose (open slots and Mason Core picks): they can move between terms freely. */
const elective = (x: StrategyCourse): boolean => x.source === 'code-fill' || x.source === 'core-pick'

const mentions = (e: PrereqExpr | undefined, code: string): boolean =>
  !e ? false : typeof e === 'string' ? e === code : 'code' in e ? e.code === code : 'all' in e ? e.all.some((x) => mentions(x, code)) : e.any.some((x) => mentions(x, code))

/** A final term at or below this many credits (two or three courses) costs a whole semester. */
const SHORT_TAIL_CREDITS = 8

const bandMax = (campus: StrategySemester['campus']): number => (campus === 'Fairfax' ? FAIRFAX_FLAT_TUITION_MAX_CREDITS : FLAT_TUITION_MAX_CREDITS)
const creditsOf = (m: StrategySemester): number => m.courses.reduce((n, x) => n + x.credits, 0)

interface FitContext {
  c: GoalConstraints
  prereqs: PrereqMap
  orderAfter?: PrereqMap
  have: ReadonlyMap<string, string | null>
  /** The student's own per-term load: a ceiling that rebalancing never passes (a 1-2 credit leftover aside). */
  stated?: number
  /** Mason Korea student's two named Fairfax terms, in order. */
  fairfaxPair?: [string, string]
  termCaps: Readonly<Record<string, number>>
}

/**
 * Keeps leftover credits off the end (tuition): the flat-rate band is 12-16 cr in Songdo and 12-15 cr in Fairfax.
 *  1. A regular term above its campus band moves courses into earlier regular terms that still have band room.
 *  2. A last term with only a course or two (<= 6 cr) is spread into earlier regular terms with band room.
 * Moves go earlier only and only when the course's prerequisites are already met there, so later courses stay valid.
 * Summers, leave terms, registered courses, a stated per-term load and per-term caps are never pushed past.
 * Campuses are read after the "last N terms at Fairfax" rule, so a Fairfax term is held to 15 cr.
 */
function fitTuitionBands(rows: StrategySemester[], ctx: FitContext): StrategySemester[] {
  let out = rows.map((m) => ({ ...m, courses: [...m.courses] }))
  const registered = new Set(ctx.c.registered ?? [])
  const campusOf = (rs: StrategySemester[]) => applyLastN(rs, ctx.c).map((m) => m.campus)
  // `extra`: a 1-2 credit leftover (a lab) may go just past the student's own load rather than cost a whole term
  const limitOf = (m: StrategySemester, campus: StrategySemester['campus'], extra = 0) => Math.min(bandMax(campus), (ctx.stated ?? Infinity) + extra, ctx.termCaps[m.term] ?? Infinity)
  const canTake = (rs: StrategySemester[], i: number, x: StrategyCourse): boolean => {
    const e = ctx.prereqs[x.code]
    const soft = ctx.orderAfter?.[x.code]
    if (!e && !soft) return true
    const have = new Map(ctx.have)
    for (const m of rs.slice(0, i)) for (const y of m.courses) have.set(y.code, 'C')
    const planned = new Set(rs.flatMap((m) => m.courses.map((y) => y.code)))
    return (!e || satisfied(e, have, new Set((rs[i] as StrategySemester).courses.map((y) => y.code)))) && softSatisfied(soft, have, planned)
  }
  /** Latest earlier regular term that can take x within its band; -1 when none. */
  const targetFor = (rs: StrategySemester[], campus: StrategySemester['campus'][], before: number, x: StrategyCourse, extra = 0): number => {
    for (let t = before - 1; t >= 0; t--) {
      const m = rs[t] as StrategySemester
      if (m.kind !== 'study') continue
      if (creditsOf(m) + x.credits <= limitOf(m, campus[t] ?? m.campus, extra) && canTake(rs, t, x)) return t
    }
    return -1
  }
  /**
   * After an elective x moved from term `from` into earlier term `at`, keep course levels in order: swap it with a
   * lower-numbered elective of the same credits in the next term, step by step, so an early term gets the 100-level one.
   */
  const settle = (rs: StrategySemester[], at: number, from: number, x: StrategyCourse) => {
    if (!elective(x)) return
    let a = at
    for (let b = at + 1; b < from; b++) {
      const mb = rs[b] as StrategySemester
      if (mb.kind !== 'study') continue
      const y = mb.courses
        .filter((z) => elective(z) && z.credits === x.credits && courseNumber(z.code) < courseNumber(x.code) && !registered.has(z.code))
        .sort((p, q) => courseNumber(p.code) - courseNumber(q.code))[0]
      const ma = rs[a] as StrategySemester
      if (!y || !canTake(rs, a, y)) break
      ma.courses.splice(ma.courses.indexOf(x), 1, y)
      mb.courses.splice(mb.courses.indexOf(y), 1, x)
      a = b
    }
  }

  // 1. terms above the campus band
  const campus = campusOf(out)
  for (let s = out.length - 1; s >= 0; s--) {
    const src = out[s] as StrategySemester
    if (src.kind !== 'study') continue
    for (const x of [...src.courses].reverse()) {
      if (creditsOf(src) <= bandMax(campus[s] ?? src.campus)) break
      if (registered.has(x.code)) continue
      const t = targetFor(out, campus, s, x)
      if (t < 0) continue
      src.courses.splice(src.courses.indexOf(x), 1)
      ;(out[t] as StrategySemester).courses.push(x)
      settle(out, t, s, x)
    }
  }

  // 2. Mason Korea needs two regular Fairfax terms: a plan that ends in the first named one gets the second
  const pair = ctx.fairfaxPair
  if (pair && out.filter((m) => m.kind === 'study' && m.campus === 'Fairfax' && m.courses.length > 0).length < 2) {
    const lastRow = out.at(-1)
    if (lastRow && lastRow.term === pair[0] && compareTerms(pair[1], lastRow.term) > 0) out.push({ term: pair[1], campus: 'Fairfax', kind: 'study', courses: [] })
  }

  // 3. a short last term: fold it into earlier terms
  const study = out.map((m, i) => ({ m, i })).filter(({ m }) => m.courses.length > 0 || m === out.at(-1))
  const last = study.at(-1)
  if (!last || study.length < 2 || last.m.kind !== 'study' || creditsOf(last.m) > SHORT_TAIL_CREDITS) return out
  const tailCr = creditsOf(last.m)
  if (tailCr > 0 && !ctx.c.fairfaxTerms.includes(last.m.term) && !last.m.courses.some((x) => registered.has(x.code))) {
    const trial = out.map((m) => ({ ...m, courses: [...m.courses] }))
    trial.splice(last.i, 1)
    // trailing leave terms after the new last study term mean nothing
    while (trial.length > 0 && (trial.at(-1) as StrategySemester).courses.length === 0) trial.pop()
    const trialCampus = campusOf(trial)
    let ok = true
    const needed = (rs: StrategySemester[], code: string) => rs.some((m) => m.courses.some((y) => mentions(ctx.prereqs[y.code], code)))
    for (const x of last.m.courses) {
      let t = targetFor(trial, trialCampus, trial.length, x, tailCr <= 2 ? tailCr : 0)
      // no room where x's prerequisites are met: move an elective out of such a term into an earlier one with room
      // (STAT 350 cannot join STAT 250's term, but that term can take a prerequisite-free elective)
      for (let u = trial.length - 1; t < 0 && u >= 0; u--) {
        const mu = trial[u] as StrategySemester
        if (mu.kind !== 'study' || !canTake(trial, u, x)) continue
        for (const y of mu.courses) {
          if (!elective(y) || registered.has(y.code) || y.credits < x.credits || needed(trial, y.code)) continue
          const t2 = targetFor(trial, trialCampus, u, y)
          if (t2 < 0) continue
          mu.courses.splice(mu.courses.indexOf(y), 1)
          ;(trial[t2] as StrategySemester).courses.push(y)
          t = u
          break
        }
      }
      if (t < 0) {
        ok = false
        break
      }
      ;(trial[t] as StrategySemester).courses.push(x)
      settle(trial, t, trial.length, x)
    }
    if (ok) return trial
  }

  // 4. it has to stay (a named Fairfax term, the student's load): fill short terms from earlier electives instead.
  // A middle term under 12 cr comes first (part-time; a Fairfax term must be full-time), then the last term.
  // Summers give first, then regular terms above 12; higher-numbered electives move later, 100-level ones stay early.
  const campusNow = campusOf(out)
  // an elective, or a named course no later planned course needs first, can move later
  const later = (from: number) => out.slice(from + 1).flatMap((m) => m.courses)
  const movable = (x: StrategyCourse, from: number) => !registered.has(x.code) && (elective(x) || !later(from).some((y) => mentions(ctx.prereqs[y.code], x.code)))
  const lastStudy = last.i
  const targets = out
    .map((m, i) => ({ m, i }))
    .filter(({ m, i }) => m.kind === 'study' && creditsOf(m) < FLAT_TUITION_MIN_CREDITS && i > 0 && ctx.termCaps[m.term] === undefined && (i === lastStudy || m.courses.length > 0))
    .sort((a, b) => Number(a.i === lastStudy) - Number(b.i === lastStudy) || a.i - b.i)
  for (const { m: target, i: ti } of targets) {
    const cap = limitOf(target, campusNow[ti] ?? target.campus)
    const sources = out
      .map((m, i) => ({ m, i }))
      .filter(({ m, i }) => i < ti && (m.kind === 'summer' || (m.kind === 'study' && creditsOf(m) > FLAT_TUITION_MIN_CREDITS)))
      .sort((a, b) => Number(b.m.kind === 'summer') - Number(a.m.kind === 'summer') || b.i - a.i)
    for (const { m, i: si } of sources) {
      for (const x of [...m.courses].filter((y) => movable(y, si)).sort((p, q) => courseNumber(q.code) - courseNumber(p.code))) {
        if (creditsOf(target) >= FLAT_TUITION_MIN_CREDITS) break
        if (creditsOf(target) + x.credits > cap) continue
        if (m.kind === 'study' && creditsOf(m) - x.credits < FLAT_TUITION_MIN_CREDITS) continue
        m.courses.splice(m.courses.indexOf(x), 1)
        target.courses.push(x)
      }
    }
  }
  // a summer that gave all its courses away is gone
  out = out.filter((m) => m.kind !== 'summer' || m.courses.length > 0)
  return out.filter((m, i) => m.courses.length > 0 || m.kind === 'leave' || i < out.length - 1)
}

/** One line on why a plan still pays extra tuition or keeps a short last term (both were avoided where possible). */
export function tuitionReason(rows: readonly StrategySemester[], policy: Policy, stated: number | undefined, lang: 'ko' | 'en', fairfaxTerms: readonly string[] = []): Claim | null {
  const ko = lang === 'ko'
  const over = rows.filter((m) => m.kind === 'study' && creditsOf(m) > bandMax(m.campus))
  if (over.length > 0) {
    const extra = over.reduce((n, m) => n + creditsOf(m) - bandMax(m.campus), 0)
    const text =
      stated !== undefined && stated > FAIRFAX_FLAT_TUITION_MAX_CREDITS
        ? ko
          ? `학기당 ${stated}학점으로 정해서 학비 기준(송도 16·Fairfax 15학점)을 넘어요 (+${extra}학점).`
          : `Your ${stated}-credit load goes over the flat-tuition limit (Songdo 16, Fairfax 15): +${extra} cr.`
        : policy.load > FLAT_TUITION_MAX_CREDITS
          ? ko
            ? `이 속도로 졸업하려면 학비 기준(송도 16·Fairfax 15학점)보다 많이 들어야 해요 (+${extra}학점).`
            : `Graduating this fast needs more than the flat-tuition limit (Songdo 16, Fairfax 15): +${extra} cr.`
          : ko
            ? `앞 학기에 옮길 자리가 없어 학비 기준을 넘어요 (+${extra}학점).`
            : `No earlier term has room, so this goes over the flat-tuition limit: +${extra} cr.`
    return { text, basis: 'estimate' }
  }
  const study = rows.filter((m) => m.courses.length > 0)
  const last = study.at(-1)
  if (!last || study.length < 2 || last.kind !== 'study' || creditsOf(last) > SHORT_TAIL_CREDITS) return null
  const cr = creditsOf(last)
  const text =
    fairfaxTerms.includes(last.term) && fairfaxTerms.length >= 2
      ? ko
        ? `Fairfax 2학기(${fairfaxTerms.slice(0, 2).join(', ')})를 채워야 해서 마지막 학기가 ${cr}학점이에요.`
        : `The two Fairfax terms (${fairfaxTerms.slice(0, 2).join(', ')}) must both be taken, so the last one has only ${cr} cr.`
      : stated !== undefined
      ? ko
        ? `학기당 ${stated}학점 조건이라 마지막 학기(${last.term})가 ${cr}학점뿐이에요.`
        : `With your ${stated}-credit load, the last term (${last.term}) has only ${cr} cr.`
      : ko
        ? `선수과목 순서와 학기당 한도 때문에 마지막 학기(${last.term})가 ${cr}학점뿐이에요.`
        : `Prerequisite order and term limits leave only ${cr} cr in the last term (${last.term}).`
  return { text, basis: 'estimate' }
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
        ? '여름 9~12학점은 5주 안에 듣는 거라 힘들고, 열리는 과목도 적어요. 12학점 넘게 들으려면 Advisor 승인이 필요해요.'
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
    const c = inp.constraints
    const stated = c.perTermCredits ? Math.max(6, Math.min(18, c.perTermCredits)) : undefined
    const reason = tuitionReason(rows, POLICIES[id], stated, lang, c.fairfaxTerms)
    const risks: Claim[] = [...(reason ? [reason] : []), ...(heavySummer ? [heavySummerNote] : []), assumption]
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
