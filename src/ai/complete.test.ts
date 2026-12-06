import { expect, test } from 'vitest'
import { validatePlan } from '../lib/engine.ts'
import { parseGoalConstraints } from './constraints'
import { completeStrategy, type CompleteOptions } from './complete'
import { prereqMapFor, resolveProgram } from './knowledge'
import type { Strategy } from './schema'
import { course, freeCodes, sem, strat, syntheticProfile } from './testkit'

const profile = syntheticProfile()
const prereqs = prereqMapFor(resolveProgram(profile.student)?.id).map
const opts = (goal = 'plain goal', extra: Partial<CompleteOptions> = {}): CompleteOptions => ({ profile, constraints: parseGoalConstraints(goal), prereqs, studentCampus: 'Songdo', lang: 'ko', ...extra })
const check = (s: Strategy) => validatePlan(profile, s.semesters.map((m) => ({ term: m.term, kind: m.kind, courses: m.kind === 'leave' ? [] : m.courses.map((c) => ({ code: c.code, credits: c.credits })) })), { prereqs })
const creditsOf = (s: Strategy, term: string): number => s.semesters.find((m) => m.term === term)?.courses.reduce((n, c) => n + c.credits, 0) ?? 0
const study = (s: Strategy) => s.semesters.filter((m) => m.kind === 'study' && m.courses.length > 0)

test('a term over 18 credits hands its surplus placeholders to the nearest later term with room', () => {
  const plan = strat('A', [sem('Spring 2027', 'Songdo', 'study', freeCodes(7)), sem('Fall 2027', 'Songdo', 'study', freeCodes(3, false))])
  const { strategy, report } = completeStrategy(plan, opts())
  expect(creditsOf(strategy, 'Spring 2027')).toBe(18)
  expect(report.moved).toEqual([{ code: expect.stringMatching(/^FREE 3/), from: 'Spring 2027', to: 'Fall 2027' }])
  expect(creditsOf(strategy, 'Fall 2027')).toBeGreaterThanOrEqual(12)
  expect(strategy.risks.some((r) => /과목을 다른 학기로 옮겼어요/.test(r.text))).toBe(true)
})

test('a summer term over 12 credits is reduced to 12', () => {
  const plan = strat('A', [sem('Spring 2027', 'Songdo', 'study', freeCodes(4)), sem('Summer 2027', 'Songdo', 'summer', freeCodes(6, false)), sem('Fall 2027', 'Songdo', 'study', freeCodes(3, false))])
  const { strategy } = completeStrategy(plan, opts())
  expect(creditsOf(strategy, 'Summer 2027')).toBeLessThanOrEqual(12)
})

test('a preferred load of 15 per term is the limit when the goal states it', () => {
  const plan = strat('A', [sem('Spring 2027', 'Songdo', 'study', freeCodes(6)), sem('Fall 2027', 'Songdo', 'study', freeCodes(2, false))])
  const { strategy } = completeStrategy(plan, opts('학기당 15학점 정도 듣고 싶어요'))
  expect(creditsOf(strategy, 'Spring 2027')).toBe(15)
})

test('a course that a later planned course needs as a prerequisite is never moved', () => {
  const custom = { 'ECON 340': { all: [{ code: 'MATH 113' }] } }
  const real = (code: string) => ({ ...course(code), satisfies: ['x'] })
  const plan = strat('A', [{ term: 'Spring 2027', campus: 'Songdo', kind: 'study', courses: [real('MATH 113'), real('ECON 400'), real('ECON 399'), real('ECON 322'), real('ECON 330'), real('ECON 331'), real('ECON 332')] }, sem('Fall 2027', 'Songdo', 'study', ['ECON 340'])])
  const { strategy, report } = completeStrategy(plan, opts('plain goal', { prereqs: custom }))
  expect(strategy.semesters.find((m) => m.term === 'Spring 2027')?.courses.map((c) => c.code)).toContain('MATH 113')
  expect(report.moved.map((m) => m.code)).not.toContain('MATH 113')
  const m113 = strategy.semesters.findIndex((m) => m.courses.some((c) => c.code === 'MATH 113'))
  const e340 = strategy.semesters.findIndex((m) => m.courses.some((c) => c.code === 'ECON 340'))
  expect(m113).toBeLessThan(e340)
})

test('lower-level free slots become upper-level slots while upper credits are missing', () => {
  const lower = ['FREE 100', 'FREE 101', 'FREE 102', 'FREE 103', 'FREE 104', 'FREE 105', 'FREE 106', 'FREE 107', 'FREE 108', 'FREE 109', 'FREE 110', 'FREE 111', 'FREE 112', 'FREE 113', 'FREE 114', 'FREE 115', 'FREE 116', 'FREE 117']
  const plan = strat('A', [sem('Spring 2027', 'Songdo', 'study', lower.slice(0, 5)), sem('Fall 2027', 'Songdo', 'study', lower.slice(5, 10)), sem('Spring 2028', 'Songdo', 'study', lower.slice(10, 15)), sem('Fall 2028', 'Songdo', 'study', lower.slice(15))])
  expect(check(plan).upperShortfall).toBeGreaterThan(0)
  const { strategy, report } = completeStrategy(plan, opts())
  const after = check(strategy)
  expect(after.upperShortfall).toBe(0)
  expect(report.relabeledCredits).toBeGreaterThan(0)
  const relabeled = strategy.semesters.flatMap((m) => m.courses).filter((c) => c.source === 'code-fill')
  expect(relabeled.length).toBeGreaterThan(0)
  expect(relabeled.every((c) => /^FREE \d{3}$/.test(c.code) && /남은 요건 3학점 \(과목 미정\)/.test(c.why))).toBe(true)
})

test('a short plan gets existing terms topped up, then new terms that respect leave and the last-two Fairfax rule', () => {
  const goal = 'Fall 2027 인턴십 때문에 한 학기 쉬고 싶어. 마지막 두 학기는 Fairfax에서 보내고 싶어.'
  const plan = strat('A', [sem('Spring 2027', 'Songdo', 'study', freeCodes(4)), sem('Fall 2027', 'None', 'leave', [])])
  const { strategy, report } = completeStrategy(plan, opts(goal))
  const v = check(strategy)
  expect(v.creditsShortfall).toBe(0)
  expect(v.upperShortfall).toBe(0)
  expect(v.projectedGraduationTerm).not.toBeNull()
  expect(strategy.semesters.find((m) => m.term === 'Fall 2027')).toMatchObject({ kind: 'leave', campus: 'None', courses: [] })
  expect(report.addedTerms.length).toBeGreaterThan(0)
  expect(report.addedTerms).not.toContain('Fall 2027')
  const tail = study(strategy).slice(-2)
  expect(tail.map((m) => m.campus)).toEqual(['Fairfax', 'Fairfax'])
  const added = strategy.semesters.flatMap((m) => m.courses).filter((c) => c.source === 'code-fill')
  expect(added.length).toBeGreaterThan(0)
  expect(added.every((c) => /^FREE \d{3}$/.test(c.code))).toBe(true) // no course code is invented
  expect(strategy.risks.at(-1)?.text).toMatch(/^코드가 \d+학점을 채웠어요 \(새 학기 \d+개 포함\) — 과목을 직접 고르세요$/)
  expect(strategy.risks.at(-1)?.basis).toBe('estimate')
})

test('military leave terms inside the plan push courses later instead of deleting them', () => {
  const plan = strat('A', [sem('Spring 2027', 'Songdo', 'study', freeCodes(5)), sem('Fall 2027', 'Songdo', 'study', freeCodes(5, false)), sem('Spring 2028', 'Songdo', 'study', freeCodes(5, false))])
  const total = plan.semesters.flatMap((m) => m.courses).length
  const { strategy } = completeStrategy(plan, opts('2027년 가을에 입대하고 두 학기 동안 휴학해요.'))
  expect(strategy.semesters.filter((m) => m.kind === 'leave').map((m) => m.term)).toEqual(['Fall 2027', 'Spring 2028'])
  expect(strategy.semesters.filter((m) => m.kind === 'leave').every((m) => m.courses.length === 0)).toBe(true)
  expect(strategy.semesters.flatMap((m) => m.courses).filter((c) => c.source !== 'code-fill').length).toBe(total)
  expect(strategy.semesters.map((m) => m.term)).toEqual([...new Set(strategy.semesters.map((m) => m.term))])
})

test('completing twice changes nothing', () => {
  const goal = 'Fall 2027 인턴십 때문에 한 학기 쉬고 싶어. 마지막 두 학기는 Fairfax에서 보내고 싶어.'
  const plan = strat('A', [sem('Spring 2027', 'Songdo', 'study', freeCodes(7)), sem('Fall 2027', 'None', 'leave', [])])
  const once = completeStrategy(plan, opts(goal))
  const twice = completeStrategy(once.strategy, opts(goal))
  expect(twice.strategy).toEqual(once.strategy)
  expect(twice.report.addedCredits + twice.report.relabeledCredits + twice.report.moved.length).toBe(0)
})

test('an already complete plan is untouched', () => {
  const plan = strat('A', ['Spring 2027', 'Fall 2027', 'Spring 2028', 'Fall 2028', 'Spring 2029', 'Fall 2029'].map((t, i) => sem(t, 'Songdo', 'study', freeCodes(5, i === 0))))
  const { strategy, report } = completeStrategy(plan, opts())
  expect(strategy).toEqual(plan)
  expect(report.addedCredits).toBe(0)
})

test('English goals get English labels and notes', () => {
  const plan = strat('A', [sem('Spring 2027', 'Songdo', 'study', freeCodes(4))])
  const { strategy } = completeStrategy(plan, opts('plain', { lang: 'en' }))
  expect(strategy.risks.at(-1)?.text).toMatch(/^Code filled \d+ credits/)
})

test('courses already in progress, repeated in the plan or written as patterns become labelled slots', () => {
  // the synthetic transcript has ECON 321 and STAT 350 in progress and ECON 306 passed
  const plan = strat('A', [sem('Spring 2027', 'Songdo', 'study', ['ECON 321', 'ECON 400', 'ECON 3XX', 'ECON 330', 'ECON 331']), sem('Fall 2027', 'Songdo', 'study', ['STAT 350', 'ECON 400', 'ECON 332', 'ECON 333', 'ECON 334'])])
  const { strategy, report } = completeStrategy(plan, opts())
  const codes = strategy.semesters.flatMap((m) => m.courses).map((c) => c.code)
  expect(codes).not.toContain('ECON 321')
  expect(codes).not.toContain('STAT 350')
  expect(codes).not.toContain('ECON 3XX')
  expect(codes.filter((c) => c === 'ECON 400')).toHaveLength(1)
  expect(report.replacedCredits).toBe(12)
  expect(check(strategy).issues.filter((i) => i.severity === 'error' && /duplicate/.test(i.kind))).toEqual([])
  expect(strategy.risks.at(-1)?.text).toMatch(/^코드가 \d+학점을 채웠어요/)
  expect(completeStrategy(strategy, opts()).strategy).toEqual(strategy)
})
