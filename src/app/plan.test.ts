import { expect, test } from 'vitest'
import { addNextSemester, moveCourse, removeCourse } from './plan'
import type { Strategy } from './model'

const strategy: Strategy = {
  id: 'B', name: 'Second', origin: 'ai', pros: [], cons: [], risks: [],
  semesters: [{ term: 'Spring 2027', kind: 'study', courses: [{ code: 'FREE 1', credits: 3 }, { code: 'FREE 1', credits: 3 }] }],
}

test('moves or removes exactly one selected course, even when codes repeat', () => {
  const moved = moveCourse(strategy, 'Spring 2027', 1, 'Fall 2027')
  expect(moved.semesters.map((term) => term.courses.length)).toEqual([1, 1])
  expect(removeCourse(strategy, 'Spring 2027', 1).semesters[0]?.courses).toHaveLength(1)
  expect(strategy.semesters[0]?.courses).toHaveLength(2)
})

test('adds a first term to an empty plan', () => {
  const extended = addNextSemester({ ...strategy, semesters: [] }, 'Spring 2027')
  expect(extended.semesters[0]?.term).toBe('Spring 2027')
})
