import { expect, test } from 'vitest'
import { defaultAnswers, preferredPlan, toConstraints, toGoalText, toTermCaps, upcomingTerms } from './quick'

test('military without a length: 3 regular terms from the start, marked assumed', () => {
  const c = toConstraints({ ...defaultAnswers(), next: 'military', awayStart: 'Spring 2027' }, 'Fall 2026')
  expect(c.leaveTerms).toEqual(['Spring 2027', 'Fall 2027', 'Spring 2028'])
  expect(c.military).toMatchObject({ terms: 3, assumed: true, start: 'Spring 2027' })
})

test('fairfax and load answers become planner constraints', () => {
  const c = toConstraints({ ...defaultAnswers(), fairfax: 'lastTwo', load: 12 }, 'Fall 2026')
  expect(c).toMatchObject({ leaveTerms: [], lastN: { n: 2, campus: 'Fairfax' }, perTermCredits: 12 })
  expect(toConstraints({ ...defaultAnswers(), fairfax: 'term', fairfaxTerm: 'Fall 2027' }, 'Fall 2026').fairfaxTerms).toEqual(['Fall 2027', 'Spring 2028'])
})

test('a Fairfax term that is also a leave term is dropped', () => {
  const c = toConstraints({ ...defaultAnswers(), next: 'leave', awayTerms: 1, fairfax: 'term', fairfaxTerm: 'Fall 2026' }, 'Fall 2026')
  expect(c.fairfaxTerms).toEqual([])
})

test('goal text for the counselor, extra text appended', () => {
  const g = toGoalText({ ...defaultAnswers(), next: 'military', awayTerms: 4, aims: ['gpa'] }, 'Fall 2026', 'ko', '수학이 약해요')
  expect(g).toBe('Fall 2026부터 군복무로 4학기 휴학, GPA 올리기.\n수학이 약해요')
})

test('upcoming regular terms skip summer', () => {
  expect(upcomingTerms('Fall 2026', 3)).toEqual(['Fall 2026', 'Spring 2027', 'Fall 2027'])
})

test('internship with classes: no leave, a 6-credit cap instead', () => {
  const a = { ...defaultAnswers(), next: 'intern' as const, internClasses: true, awayTerms: 2 }
  expect(toConstraints(a, 'Fall 2026').leaveTerms).toEqual([])
  expect(toTermCaps(a, 'Fall 2026')).toEqual({ 'Fall 2026': 6, 'Spring 2027': 6 })
})

test('aims point the code-only view at a plan', () => {
  expect(preferredPlan({ ...defaultAnswers(), aims: ['gpa'] })).toBe('light')
  expect(preferredPlan({ ...defaultAnswers(), aims: ['fast', 'gpa'] })).toBe('fast')
  expect(preferredPlan({ ...defaultAnswers(), load: 12, aims: ['fast'] })).toBe('goal')
  expect(preferredPlan(defaultAnswers())).toBeUndefined()
})
