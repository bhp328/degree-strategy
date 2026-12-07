import { creditSummary, isUpperLevel, validatePlan, courseNumber } from '../lib/engine'
import type { Plan, PlanValidation, PrereqMap, ValidationIssue } from '../lib/engine'
import { compareTerms, formatTerm, nextPlanningTerm, nextTerm, nextTerms, parseTerm } from '../lib/terms'
import { isPassingGrade } from '../lib/grades'
import { normalizeCode } from '../lib/textUtil'
import type { AcademicProfile, RequirementBlock } from '../lib/types'
import type { PCourse, Semester, Strategy } from './model'

export const PER_TERM_TARGET = 15

/* ---------- evaluation (all numbers come from engine code, never from the AI) ---------- */

export interface Evaluated {
  validation: PlanValidation
  gradTerm: string | null
  credits: number
  shortfall: number
  peak: number
  load: 1 | 2 | 3 | 4 | 5
  summers: number
  errors: number
  warnings: number
  issuesByTerm: Map<string, ValidationIssue[]>
}

export function toPlan(s: Strategy): Plan {
  return s.semesters.map((m) => ({
    term: m.term,
    kind: m.kind,
    courses: m.kind === 'leave' ? [] : m.courses.map((c) => ({ code: c.code, credits: c.credits, title: c.title })),
  }))
}

export function evaluate(profile: AcademicProfile, s: Strategy, prereqs: PrereqMap): Evaluated {
  const plan = toPlan(s)
  const validation = validatePlan(profile, plan, { prereqs })
  const peak = Math.max(0, ...plan.map((t) => t.courses.reduce((n, c) => n + c.credits, 0)))
  const summers = s.semesters.filter((m) => parseTerm(m.term)?.season === 'Summer' && m.courses.length > 0).length
  const earliest = startTermFor(profile)
  for (const term of validation.terms) {
    if (compareTerms(term.term, earliest) < 0 && !validation.issues.some((issue) => issue.kind === 'term_not_future' && issue.term === term.term)) {
      validation.issues.push({ severity: 'error', kind: 'term_not_future', term: term.term, message: `${term.term} precedes the first planning term (${earliest}).` })
    }
  }
  const errors = validation.issues.filter((i) => i.severity === 'error').length
  const warnings = validation.issues.filter((i) => i.severity === 'warning').length
  let load = peak <= 12 ? 1 : peak <= 15 ? 2 : peak <= 17 ? 3 : peak <= 18 ? 4 : 5
  if (summers >= 2 || warnings > 0) load += 1
  const issuesByTerm = new Map<string, ValidationIssue[]>()
  for (const i of validation.issues) {
    const k = i.term ?? ''
    const list = issuesByTerm.get(k)
    if (list) list.push(i)
    else issuesByTerm.set(k, [i])
  }
  return {
    validation,
    gradTerm: validation.projectedGraduationTerm,
    credits: validation.projectedTotalCredits,
    shortfall: validation.creditsShortfall,
    peak,
    load: Math.min(5, load) as Evaluated['load'],
    summers,
    errors,
    warnings,
    issuesByTerm,
  }
}

/** Regular (Spring/Fall) semesters from a to b. Positive: b is later. */
export function semestersBetween(a: string | null, b: string | null): number | null {
  const ta = parseTerm(a)
  const tb = parseTerm(b)
  if (!ta || !tb) return null
  const c = compareTerms(ta, tb)
  if (c === 0) return 0
  const [lo, hi, sign] = c < 0 ? [ta, tb, 1] : [tb, ta, -1]
  let n = 0
  let cur = lo
  for (let i = 0; i < 40 && compareTerms(cur, hi) < 0; i++) {
    cur = nextTerm(cur)
    if (cur.season !== 'Summer') n++
  }
  return n * sign
}

/** All terms (incl. summers) spanned by the strategies, as one shared axis. */
export function slotRange(strategies: readonly Strategy[], gradTerms: readonly (string | null)[] = []): string[] {
  const all: string[] = [...gradTerms.filter((x): x is string => !!x)]
  for (const s of strategies) for (const m of s.semesters) if (parseTerm(m.term)) all.push(m.term)
  if (all.length === 0) return []
  all.sort(compareTerms)
  const first = parseTerm(all[0])
  const last = parseTerm(all[all.length - 1])
  if (!first || !last) return []
  const out = [formatTerm(first)]
  let cur = first
  for (let i = 0; i < 24 && compareTerms(cur, last) < 0; i++) {
    cur = nextTerm(cur)
    out.push(formatTerm(cur))
  }
  return out
}

export function shortYear(term: string): string {
  const t = parseTerm(term)
  return t ? `’${String(t.year).slice(2)}` : ''
}

/* ---------- start term ---------- */

export function startTermFor(profile: AcademicProfile, now = new Date()): string {
  const inProg = profile.attempts.filter((a) => a.status === 'in_progress' && parseTerm(a.term)).map((a) => a.term)
  const done = profile.attempts.filter((a) => a.status === 'completed' && parseTerm(a.term)).map((a) => a.term)
  const pick = (xs: string[]): string | null => (xs.length ? [...xs].sort(compareTerms)[xs.length - 1] ?? null : null)
  const base = pick(inProg) ?? pick(done)
  return nextPlanningTerm(now, base)
}

/* ---------- baseline plan: remaining requirements, 15 credits per regular term ---------- */

const PLACEHOLDER_RE = /^FREE \d{3}$/
export function isPlaceholder(code: string): boolean {
  return PLACEHOLDER_RE.test(code)
}

/** Credits of the plan that have no course chosen yet: slots the code filled and generic FREE placeholders. */
export function undecidedCredits(s: Strategy): number {
  let n = 0
  for (const m of s.semesters) if (m.kind !== 'leave') for (const c of m.courses) if (c.source === 'code-fill' || isPlaceholder(c.code)) n += c.credits
  return n
}

/** Display name of a plan course: real code, a generic placeholder, or a slot the code filled. */
export function courseLabel(c: Pick<PCourse, 'code' | 'credits' | 'source'>, t: (key: 'ws.placeholder' | 'ws.placeholderUp' | 'ws.codeFill' | 'ws.codeFillUp' | 'ws.credits', vars?: Record<string, string | number>) => string, withCredits = true): string {
  if (c.source === 'code-fill') return t(c.code.startsWith('FREE 3') ? 'ws.codeFillUp' : 'ws.codeFill', { n: c.credits })
  if (!isPlaceholder(c.code)) return c.code
  return `${t(c.code.startsWith('FREE 3') ? 'ws.placeholderUp' : 'ws.placeholder')}${withCredits && c.credits ? ` ${c.credits}${t('ws.credits')}` : ''}`
}

interface Need {
  code: string
  credits: number
  why: string
  satisfies: string[]
}

function collectNeeds(profile: AcademicProfile): Need[] {
  const held = new Set<string>()
  for (const a of profile.attempts) if (a.status !== 'completed' || isPassingGrade(a.grade)) held.add(a.code)
  const needs: Need[] = []
  const picked = new Set<string>()
  const walk = (blocks: readonly RequirementBlock[]): void => {
    for (const b of blocks) {
      if (b.status === 'complete') continue
      if (b.children.length) { walk(b.children); continue }
      // Automatic choices among alternative tracks and cumulative audit rules are unsafe.
      const options = b.stillNeeded.options
      if (options.length !== 1) continue
      const o = options[0]
      if (!o || o.mode !== 'atLeast' || o.codes.length !== 1 || o.unit !== 'courses' || o.quantity !== 1) continue
      const code = o.codes[0]
      if (!code || held.has(code) || picked.has(code)) continue
      picked.add(code)
      const credits = code === 'CDS 151' || code === 'CDS 102' ? 1 : 3
      needs.push({ code, credits, why: b.title, satisfies: [b.title] })
    }
  }
  walk(profile.requirements)
  return needs
}

export function baselinePlan(profile: AcademicProfile, prereqs: PrereqMap, lang: 'ko' | 'en'): Strategy {
  const needs = collectNeeds(profile)
  const sum = creditSummary(profile.attempts)
  let freeUpper = needs.filter((n) => isPlaceholder(n.code) && courseNumber(n.code) >= 300).length
  let freeLower = needs.filter((n) => isPlaceholder(n.code) && courseNumber(n.code) < 300).length
  const freeLabel = lang === 'ko' ? '졸업 학점 채우기' : 'Credits to reach 120'
  const upperHave = needs.filter((n) => isUpperLevel(n.code)).reduce((s, n) => s + n.credits, 0)
  for (let up = upperHave; up < sum.upperRemaining; up += 3) {
    needs.push({ code: `FREE ${300 + freeUpper++}`, credits: 3, why: freeLabel, satisfies: [] })
  }
  let total = needs.reduce((s, n) => s + n.credits, 0)
  while (total < sum.creditsRemaining) {
    needs.push({ code: `FREE ${100 + freeLower++}`, credits: Math.min(3, sum.creditsRemaining - total), why: freeLabel, satisfies: [] })
    total += Math.min(3, sum.creditsRemaining - total)
  }
  // lower-division and real courses first; placeholders last
  needs.sort((a, b) => Number(isPlaceholder(a.code)) - Number(isPlaceholder(b.code)) || courseNumber(a.code) - courseNumber(b.code))

  const start = startTermFor(profile)
  const termNames = [start, ...nextTerms(start, 11, { includeSummer: false }).map(formatTerm)]
  const plan: { term: string; courses: PCourse[] }[] = []
  let remaining = [...needs]
  for (const term of termNames) {
    if (remaining.length === 0) break
    const here: PCourse[] = []
    let credits = 0
    const rest: Need[] = []
    for (const n of remaining) {
      if (credits + n.credits > PER_TERM_TARGET) {
        rest.push(n)
        continue
      }
      const trial: Plan = [
        ...plan.map((p) => ({ term: p.term, courses: p.courses })),
        { term, courses: [...here, n].map((c) => ({ code: c.code, credits: c.credits })) },
      ]
      const bad = validatePlan(profile, trial, { prereqs }).issues.some((i) => i.kind === 'prereq' && i.code === n.code)
      if (bad) {
        rest.push(n)
        continue
      }
      here.push({ code: n.code, credits: n.credits, why: n.why, satisfies: n.satisfies })
      credits += n.credits
    }
    remaining = rest
    plan.push({ term, courses: here })
  }
  if (remaining.length > 0 && plan.length > 0) {
    // could not place (prereq chains too long for the window): append to the last term, validation will flag it
    const last = plan[plan.length - 1]
    if (last) for (const n of remaining) last.courses.push({ code: n.code, credits: n.credits, why: n.why, satisfies: n.satisfies })
  }
  const semesters: Semester[] = plan.filter((p) => p.courses.length > 0).map((p) => ({ term: p.term, kind: 'study', courses: p.courses }))
  return {
    id: 'baseline',
    name: lang === 'ko' ? '학점 배분 초안' : 'Baseline plan',
    thesis: lang === 'ko' ? '학점 총량만 배분한 편집 초안 · 요건 선택과 휴학 일정은 아직 반영하지 않았어요' : 'Remaining requirements, 15 credits a term, no breaks',
    semesters,
    pros: [],
    cons: [],
    risks: [],
    origin: 'baseline',
  }
}

/* ---------- editing helpers (pure) ---------- */

const cloneSem = (m: Semester): Semester => ({ ...m, courses: m.courses.map((c) => ({ ...c })) })
export const cloneStrategy = (s: Strategy): Strategy => ({ ...s, semesters: s.semesters.map(cloneSem) })

function ensureSemester(s: Strategy, term: string): Semester {
  let m = s.semesters.find((x) => x.term === term)
  if (!m) {
    m = { term, kind: parseTerm(term)?.season === 'Summer' ? 'summer' : 'study', courses: [] }
    s.semesters.push(m)
    s.semesters.sort((a, b) => compareTerms(a.term, b.term))
  }
  return m
}

export function removeCourse(s: Strategy, term: string, index: number): Strategy {
  const n = cloneStrategy(s)
  const m = n.semesters.find((x) => x.term === term)
  if (!m?.courses[index]) return s
  m.courses.splice(index, 1)
  return n
}

/** Swap a recommended Mason Core course for one of its alternatives (the old one becomes an alternative). */
export function swapCorePick(s: Strategy, term: string, index: number, alt: string): Strategy {
  const n = cloneStrategy(s)
  const m = n.semesters.find((x) => x.term === term)
  const c = m?.courses[index]
  if (!m || !c || c.source !== 'core-pick' || !c.alts?.includes(alt)) return s
  // an alternative already somewhere in the plan would be a duplicate
  if (n.semesters.some((x) => x.courses.some((y) => y.code === alt))) return s
  m.courses[index] = { ...c, code: alt, alts: [c.code, ...c.alts.filter((x) => x !== alt)] }
  return n
}

export function moveCourse(s: Strategy, from: string, index: number, to: string): Strategy {
  if (from === to) return s
  const n = cloneStrategy(s)
  const src = n.semesters.find((x) => x.term === from)
  const course = src?.courses[index]
  if (!src || !course) return s
  src.courses.splice(index, 1)
  const dst = ensureSemester(n, to)
  if (dst.kind === 'leave') dst.kind = 'study'
  dst.courses.push(course)
  return n
}

export function addCourse(s: Strategy, term: string, rawCode: string, credits: number): Strategy | null {
  const code = normalizeCode(rawCode)
  if (!code) return null
  const n = cloneStrategy(s)
  const m = ensureSemester(n, term)
  if (m.kind === 'leave') m.kind = 'study'
  m.courses.push({ code, credits: Number.isFinite(credits) && credits > 0 ? credits : 3 })
  return n
}

export function setKind(s: Strategy, term: string, kind: Semester['kind']): Strategy {
  const n = cloneStrategy(s)
  const m = n.semesters.find((x) => x.term === term)
  if (m) m.kind = kind
  return n
}

export function addNextSemester(s: Strategy, startTerm: string): Strategy {
  const n = cloneStrategy(s)
  const last = n.semesters[n.semesters.length - 1]
  const base = last ? parseTerm(last.term) : null
  const term = base ? formatTerm(nextTerm(base, { includeSummer: false })) : startTerm
  if (!term) return s
  ensureSemester(n, term)
  return n
}
