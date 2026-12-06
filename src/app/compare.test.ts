import { expect, test } from 'vitest'
import { buildCards, tradeoffLine } from './compare'
import { makeT } from './i18n'
import type { Strategy } from './model'
import type { Evaluated } from './plan'

const t = makeT('ko')
const course = (code: string) => ({ code, credits: 3 })
const strat = (id: string, terms: [string, 'study' | 'summer' | 'leave', string[]][], risks: string[]): Strategy => ({
  id, name: id, semesters: terms.map(([term, kind, codes]) => ({ term, kind, courses: codes.map(course) })),
  pros: [], cons: [], risks: risks.map((text) => ({ text, basis: 'estimate' as const })), origin: 'ai',
})
const ev = (gradTerm: string, load: number): Evaluated => ({ gradTerm, load } as Evaluated)

const A = strat('A', [['Spring 2027', 'study', ['ECON 301', 'ECON 302', 'ECON 303', 'ECON 304', 'ECON 305']], ['Summer 2027', 'summer', ['ECON 306', 'ECON 307']], ['Fall 2027', 'study', ['ECON 308', 'ECON 309']]], ['여름학기 개설이 적을 수 있어요', '마지막 학기가 가벼워요'])
const B = strat('B', [['Spring 2027', 'study', ['ECON 301', 'ECON 302', 'ECON 303']], ['Fall 2027', 'study', ['ECON 308', 'ECON 309', 'ECON 310', 'ECON 311']]], ['여름학기 개설이 적을 수 있어요.'])
const evals = new Map([['A', ev('Fall 2027', 3)], ['B', ev('Fall 2027', 2)]])

test('same graduation term: the trade-off line is computed from the plans', () => {
  expect(tradeoffLine([A, B], evals, t)).toBe('졸업 학기는 같아요 · 여름학기 1회 vs 없음 · 부담 3/5 vs 2/5 · 최대 학점 15 vs 12')
  expect(tradeoffLine([A, B], new Map([['A', ev('Fall 2027', 3)], ['B', ev('Spring 2028', 2)]]), t)).toBeNull()
})

test('each card shows the first risk the other strategy does not repeat, else the first difference', () => {
  const [a, b] = buildCards([A, B], evals, t)
  expect(a?.ownRisk?.text).toBe('마지막 학기가 가벼워요')
  expect(b?.ownRisk).toBeUndefined()
  expect(b?.firstDifference).toBeTruthy()
  expect(a?.facts.find((f) => f.key === 'summers')?.differs).toBe(true)
})
