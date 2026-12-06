import { expect, test } from 'vitest'
import { syntheticProfile } from '../ai/testkit'
import { prereqMapFor, resolveProgram } from '../ai/knowledge'
import { baselineForGoal } from './baselineGoal'
import { makeT } from './i18n'
import { baselinePlan, courseLabel, evaluate } from './plan'

const profile = syntheticProfile()
const prereqs = prereqMapFor(resolveProgram(profile.student)?.id).map
const base = baselinePlan(profile, prereqs, 'ko')
const NOW = new Date('2026-12-06T00:00:00Z')
const GOAL = '내년 1학기를 마치고 군대에 가려고 해요. 마지막 두 학기는 Fairfax에서 보내고 싶어요.'

test('the no-AI draft applies the leave and Fairfax rules parsed from the goal and still reaches 120/45', () => {
  const draft = baselineForGoal(profile, base, GOAL, 'ko', prereqs, NOW)
  const leaves = draft.semesters.filter((m) => m.kind === 'leave').map((m) => m.term)
  expect(leaves).toEqual(['Fall 2027', 'Spring 2028', 'Fall 2028'])
  expect(draft.semesters.filter((m) => m.kind === 'leave').every((m) => m.courses.length === 0)).toBe(true)
  expect(draft.semesters[0]).toMatchObject({ term: 'Spring 2027', kind: 'study' })
  expect(draft.semesters[0]?.courses.length).toBeGreaterThan(0) // next term keeps its courses
  const study = draft.semesters.filter((m) => m.kind === 'study' && m.courses.length > 0)
  expect(study.slice(-2).map((m) => m.campus)).toEqual(['Fairfax', 'Fairfax'])
  const ev = evaluate(profile, draft, prereqs)
  expect(ev.shortfall).toBe(0)
  expect(ev.validation.upperShortfall).toBe(0)
  expect(draft.origin).toBe('baseline')
  expect(draft.risks.some((r) => r.basis === 'assumption' && /3학기로 가정/.test(r.text))).toBe(true)
  expect(draft.thesis).toMatch(/휴학·캠퍼스 요청은 반영/)
})

test('without constraints the draft keeps its own thesis and stays complete', () => {
  const draft = baselineForGoal(profile, base, '다음 학기에 뭘 들을까요', 'ko', prereqs, NOW)
  expect(draft.thesis).toBe(base.thesis)
  expect(evaluate(profile, draft, prereqs).shortfall).toBe(0)
})

test('code-filled slots are labelled as remaining requirements, not as courses', () => {
  const t = makeT('ko')
  expect(courseLabel({ code: 'FREE 301', credits: 3, source: 'code-fill' }, t)).toBe('남은 요건 3학점 · 상급 300+ (과목 미정)')
  expect(courseLabel({ code: 'FREE 101', credits: 3, source: 'code-fill' }, t)).toBe('남은 요건 3학점 (과목 미정)')
  expect(courseLabel({ code: 'ECON 306', credits: 3 }, t)).toBe('ECON 306')
  expect(courseLabel({ code: 'FREE 100', credits: 3 }, t)).toBe('자유 선택 과목 3학점')
})
