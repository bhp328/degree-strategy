import { expect, test } from 'vitest'
import { headlineFor } from './headline'
import { makeT } from './i18n'

const t = makeT('ko')

test('a plan that falls short states the remaining shortfall in plain Korean', () => {
  expect(headlineFor({ errors: 0, gradTerm: null, shortfall: 0, upperShortfall: 18 }, t)).toBe('300번대 이상 18학점 모자라요')
  expect(headlineFor({ errors: 0, gradTerm: null, shortfall: 12, upperShortfall: 0 }, t)).toBe('졸업까지 12학점 모자라요')
  expect(headlineFor({ errors: 0, gradTerm: null, shortfall: 24, upperShortfall: 18 }, t)).toBe('졸업까지 24학점 모자라요 (300번대 이상 18학점 포함)')
})

test('issue counts do not hide the shortfall', () => {
  expect(headlineFor({ errors: 3, gradTerm: null, shortfall: 0, upperShortfall: 18 }, t)).toBe('300번대 이상 18학점 모자라요 · 확인할 곳 3곳')
})

test('a plan that reaches graduation keeps the old headline', () => {
  expect(headlineFor({ errors: 0, gradTerm: 'Spring 2030', shortfall: 0, upperShortfall: 0 }, t)).toBe('Spring 2030 졸업')
  expect(headlineFor({ errors: 2, gradTerm: 'Spring 2030', shortfall: 0, upperShortfall: 0 }, t)).toBe('계획에서 2곳을 먼저 확인하세요')
  expect(headlineFor(undefined, t)).toBe('졸업 학기를 아직 몰라요')
})
