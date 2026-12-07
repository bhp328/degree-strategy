import { validatePlan, type PrereqExpr, type PrereqMap } from '../lib/engine.ts'
import { compareTerms, formatTerm, nextTerm, parseTerm } from '../lib/terms.ts'
import type { AcademicProfile } from '../lib/types.ts'
import type { GoalConstraints, RuleCampus } from './constraints.ts'
import type { Strategy, StrategyCourse, StrategySemester } from './schema.ts'
import { campusFixes, normalizeCode } from './validate.ts'

/**
 * Deterministic completion of a plan. Runs after the AI (and any repair) and also on the "no AI" draft, so the
 * plan reaches 120 credits / 45 upper-level credits whether or not a repair call succeeded:
 *  0. required leave terms hold no courses (later terms shift instead of the courses vanishing);
 *  1. terms over the load limit hand surplus placeholder / low-priority courses to the nearest later term with room
 *     (never a course that a later planned course needs as a prerequisite);
 *  2. generic FREE slots become upper-level slots while 45 upper credits are missing, then free-elective slots fill
 *     existing terms and new terms until 120 credits (leave terms and campus rules respected).
 * Every slot written by code carries source "code-fill" and a generic FREE code: no course code is ever invented.
 * Running it again on its own output changes nothing.
 */

export interface CompleteOptions {
  profile: AcademicProfile
  constraints: GoalConstraints
  prereqs: PrereqMap
  studentCampus: RuleCampus | null
  lang: 'ko' | 'en'
}

export interface CompletionReport {
  strategyId: string
  /** Credits of FREE slots added by code (excluding relabelled ones). */
  addedCredits: number
  /** Credits of existing FREE slots that were relabelled as upper-level slots. */
  relabeledCredits: number
  /** Credits of courses replaced by a slot because the student already passed/is taking them, they repeat in the plan, or the code is not a course. */
  replacedCredits: number
  addedTerms: string[]
  moved: { code: string; from: string; to: string }[]
  /** Terms still over the limit because every course in them is needed as a prerequisite. */
  stuck: string[]
}

const SUMMER_LIMIT = 12
const MAX_LOAD = 18
const FREE_RE = /^FREE \d{3}$/

const isSummer = (term: string): boolean => parseTerm(term)?.season === 'Summer'
const credits = (m: StrategySemester): number => m.courses.reduce((n, c) => n + c.credits, 0)
const isOff = (m: StrategySemester): boolean => m.kind === 'leave' || m.kind === 'intern'
const regularAfter = (term: string): string => {
  const t = parseTerm(term)
  return t ? formatTerm(nextTerm(t, { includeSummer: false })) : term
}
const sameSeasonNextYear = (term: string): string => {
  const t = parseTerm(term)
  return t ? formatTerm({ season: t.season, year: t.year + 1 }) : term
}

function exprCodes(e: PrereqExpr, out: Set<string>): void {
  if (typeof e === 'string') out.add(e)
  else if ('all' in e) for (const x of e.all) exprCodes(x, out)
  else if ('any' in e) for (const x of e.any) exprCodes(x, out)
  else out.add(e.code)
}

/** Planned courses that some other planned course lists as a prerequisite. */
function neededAsPrereq(rows: readonly StrategySemester[], prereqs: PrereqMap): Set<string> {
  const out = new Set<string>()
  for (const m of rows) for (const c of m.courses) {
    const e = prereqs[normalizeCode(c.code)]
    if (e) exprCodes(e, out)
  }
  return out
}

const LABEL = {
  ko: { fill: (n: number) => `남은 요건 ${n}학점 (과목 미정)`, note: '추정 · 코드가 채운 자리예요. 과목은 직접 고르세요.' },
  en: { fill: (n: number) => `Remaining requirement, ${n} cr (course not chosen)`, note: 'Estimate: a slot filled by code. Pick the course yourself.' },
}

export const filledRiskText = (lang: 'ko' | 'en', credits: number, terms: number): string =>
  lang === 'ko' ? `코드가 ${credits}학점을 채웠어요${terms ? ` (새 학기 ${terms}개 포함)` : ''} — 과목을 직접 고르세요` : `Code filled ${credits} credits${terms ? ` (including ${terms} new term(s))` : ''} — pick the courses yourself`
export const movedRiskText = (lang: 'ko' | 'en', n: number): string =>
  lang === 'ko' ? `코드가 학점 한도 때문에 ${n}과목을 다른 학기로 옮겼어요` : `Code moved ${n} course(s) to other terms because of the credit limit`

export function completeStrategy(input: Strategy, o: CompleteOptions): { strategy: Strategy; report: CompletionReport } {
  const report: CompletionReport = { strategyId: input.id, addedCredits: 0, relabeledCredits: 0, replacedCredits: 0, addedTerms: [], moved: [], stuck: [] }
  const leave = new Set(o.constraints.leaveTerms)
  const perTerm = o.constraints.perTermCredits
  const loadLimit = (m: StrategySemester): number => (isSummer(m.term) ? SUMMER_LIMIT : Math.min(MAX_LOAD, perTerm ?? MAX_LOAD))
  const fillLoad = Math.min(MAX_LOAD, perTerm ?? 15)
  const rows: StrategySemester[] = input.semesters
    .map((m) => ({ ...m, courses: m.courses.map((c) => ({ ...c })) }))
    .sort((a, b) => compareTerms(a.term, b.term))
  const sorted = (): StrategySemester[] => rows.sort((a, b) => compareTerms(a.term, b.term))

  /* 0. required leave terms hold no courses */
  for (let it = 0; it < 12; it++) {
    const bad = sorted().find((m) => leave.has(m.term) && !isOff(m) && m.courses.length > 0)
    if (!bad) break
    const badTerm = bad.term
    const movers = rows.filter((m) => compareTerms(m.term, badTerm) >= 0 && !isOff(m)).sort((a, b) => compareTerms(b.term, a.term))
    for (const m of movers) {
      const to = isSummer(m.term) ? sameSeasonNextYear(m.term) : regularAfter(m.term)
      const clash = rows.findIndex((x) => x !== m && x.term === to && isOff(x) && x.courses.length === 0)
      if (clash >= 0) rows.splice(clash, 1)
      m.term = to
    }
    rows.push({ term: badTerm, campus: 'None', kind: 'leave', courses: [] })
  }
  for (const m of rows) if (leave.has(m.term) && m.courses.length === 0 && !isOff(m)) Object.assign(m, { kind: 'leave', campus: 'None' })
  for (const t of leave) {
    const first = rows[0]
    const last = sorted().at(-1)
    if (first && last && !rows.some((m) => m.term === t) && compareTerms(t, first.term) > 0 && compareTerms(t, last.term) < 0) rows.push({ term: t, campus: 'None', kind: 'leave', courses: [] })
  }
  sorted()

  const appendRow = (): StrategySemester => {
    let cur = sorted().at(-1)?.term ?? ''
    for (let i = 0; i < 30; i++) {
      cur = regularAfter(cur)
      if (leave.has(cur)) {
        if (!rows.some((m) => m.term === cur)) rows.push({ term: cur, campus: 'None', kind: 'leave', courses: [] })
        continue
      }
      const row: StrategySemester = { term: cur, campus: 'Other', kind: 'study', courses: [] }
      rows.push(row)
      report.addedTerms.push(cur)
      sorted()
      return row
    }
    throw new Error('cannot extend the plan')
  }

  const used = new Set<string>()
  for (const m of rows) for (const c of m.courses) used.add(normalizeCode(c.code))
  const nextFree = (upper: boolean): string => {
    let n = upper ? 300 : 100
    while (used.has(`FREE ${n}`)) n++
    used.add(`FREE ${n}`)
    return `FREE ${n}`
  }

  /* 0b. courses the student already passed / is taking, repeats inside the plan and pseudo-codes ("ECON 3XX") become slots */
  const slotFor = (c: StrategyCourse, upper: boolean): StrategyCourse => ({ code: nextFree(upper), credits: c.credits, why: LABEL[o.lang].fill(c.credits), satisfies: [], source: 'code-fill' })
  const asPlan = () => rows.map((m) => ({ term: m.term, kind: m.kind, courses: (m.kind === 'leave' ? [] : m.courses).map((c) => ({ code: normalizeCode(c.code), credits: c.credits })) }))
  const DUP = new Set(['duplicate_passed', 'duplicate_in_progress', 'duplicate_in_plan'])
  const dupIssues = validatePlan(o.profile, asPlan(), { prereqs: o.prereqs }).issues.filter((i) => i.severity === 'error' && DUP.has(i.kind) && i.code && i.term)
  for (const i of dupIssues) {
    const row = rows.find((m) => m.term === i.term)
    const idx = row?.courses.findIndex((c) => normalizeCode(c.code) === i.code && c.source !== 'code-fill') ?? -1
    const c = row?.courses[idx]
    if (row && c && idx >= 0 && !FREE_RE.test(normalizeCode(c.code))) {
      row.courses[idx] = slotFor(c, Number(/\d{3}/.exec(c.code)?.[0] ?? 0) >= 300)
      report.replacedCredits += c.credits
    }
  }
  for (const m of rows) {
    m.courses = m.courses.map((c) => {
      if (/^[A-Z]{2,5} \d{3}[A-Z]?$/.test(normalizeCode(c.code))) return c
      report.replacedCredits += c.credits
      return slotFor(c, /[34][A-Za-z\d]{2}/.test(c.code))
    })
  }

  /* 1. rebalance terms over the load limit */
  const needed = neededAsPrereq(rows, o.prereqs)
  const level = (c: StrategyCourse): number => Number(/\d{3}/.exec(normalizeCode(c.code))?.[0] ?? 0)
  // placeholders first, then courses that fill no named requirement, then lower-level, then the rest
  const priority = (c: StrategyCourse): number => (FREE_RE.test(normalizeCode(c.code)) ? 0 : c.satisfies.length === 0 ? 1 : level(c) < 300 ? 2 : 3)
  const pinnedCodes = new Set((o.constraints.registered ?? []).map(normalizeCode))
  const place = (course: StrategyCourse, after: string): void => {
    const target = sorted().find((r) => compareTerms(r.term, after) > 0 && !isOff(r) && credits(r) + course.credits <= loadLimit(r)) ?? appendRow()
    target.courses.push(course)
    report.moved.push({ code: normalizeCode(course.code), from: after, to: target.term })
  }
  for (const row of [...sorted()]) {
    if (isOff(row)) continue
    while (credits(row) > loadLimit(row)) {
      const movable = row.courses.filter((c) => !needed.has(normalizeCode(c.code)) && !pinnedCodes.has(normalizeCode(c.code))).sort((a, b) => priority(a) - priority(b) || b.credits - a.credits)
      const pick = movable[0]
      if (!pick) {
        report.stuck.push(row.term)
        break
      }
      row.courses.splice(row.courses.indexOf(pick), 1)
      place(pick, row.term)
    }
  }

  /* 2. fill the upper-level target, then the credit target */
  const toPlan = () => rows.map((m) => ({ term: m.term, kind: m.kind, courses: (isOff(m) && m.kind === 'leave' ? [] : m.courses).map((c) => ({ code: normalizeCode(c.code), credits: c.credits })) }))
  let pv = validatePlan(o.profile, toPlan(), { prereqs: o.prereqs })
  let upperNeed = pv.upperShortfall
  for (const m of sorted()) {
    if (isOff(m)) continue
    for (const c of m.courses) {
      if (upperNeed <= 0) break
      if (!FREE_RE.test(normalizeCode(c.code)) || Number(normalizeCode(c.code).slice(5)) >= 300) continue
      c.code = nextFree(true)
      c.why = LABEL[o.lang].fill(c.credits)
      c.satisfies = []
      c.source = 'code-fill'
      upperNeed -= c.credits
      report.relabeledCredits += c.credits
    }
  }
  const slots: StrategyCourse[] = []
  let upperLeft = Math.max(0, upperNeed)
  let totalLeft = Math.max(0, pv.creditsShortfall)
  while (upperLeft > 0) {
    const cr = Math.min(3, upperLeft)
    slots.push({ code: nextFree(true), credits: cr, why: LABEL[o.lang].fill(cr), satisfies: [], source: 'code-fill' })
    upperLeft -= cr
    totalLeft -= cr
  }
  while (totalLeft > 0) {
    const cr = Math.min(3, totalLeft)
    slots.push({ code: nextFree(false), credits: cr, why: LABEL[o.lang].fill(cr), satisfies: [], source: 'code-fill' })
    totalLeft -= cr
  }
  for (const slot of slots) {
    const row = sorted().find((r) => !isOff(r) && !isSummer(r.term) && credits(r) + slot.credits <= fillLoad) ?? (() => {
      const added = appendRow()
      return added
    })()
    row.courses.push(slot)
    report.addedCredits += slot.credits
  }

  /* 3. campus: new study terms follow the previous term, then the explicit campus rules decide */
  let prev: RuleCampus | null = o.studentCampus
  for (const m of sorted()) {
    if (isOff(m)) {
      m.campus = 'None'
      continue
    }
    if (m.campus === 'Songdo' || m.campus === 'Fairfax') prev = m.campus
    else m.campus = prev ?? 'Songdo'
  }
  pv = validatePlan(o.profile, toPlan(), { prereqs: o.prereqs })
  const draft: Strategy = { ...input, semesters: rows }
  const fixes = campusFixes(draft, pv.projectedGraduationTerm, o.constraints)
  for (const m of rows) {
    const f = fixes.get(m.term)
    if (f && m.kind === 'study') m.campus = f
  }

  /* 4. say what code did (once) */
  const risks = [...input.risks]
  const filled = report.addedCredits + report.relabeledCredits + report.replacedCredits
  const has = (prefix: string): boolean => risks.some((r) => r.text.startsWith(prefix))
  if (filled > 0 && !has(o.lang === 'ko' ? '코드가 ' : 'Code filled')) risks.push({ text: filledRiskText(o.lang, filled, report.addedTerms.length), basis: 'estimate' })
  if (report.moved.length > 0 && !has(o.lang === 'ko' ? '코드가 학점 한도' : 'Code moved')) risks.push({ text: movedRiskText(o.lang, report.moved.length), basis: 'estimate' })
  return { strategy: { ...input, semesters: rows, risks }, report }
}

export function completeStrategies(list: readonly Strategy[], o: CompleteOptions): { strategies: Strategy[]; reports: CompletionReport[] } {
  const done = list.map((s) => completeStrategy(s, o))
  return { strategies: done.map((d) => d.strategy), reports: done.map((d) => d.report) }
}
