import { expect, test } from 'vitest'
import { cleanModelConstraints, mergeConstraints, parseGoalConstraints } from './constraints'

test('Korean goal: leave term, last two semesters at Fairfax', () => {
  const c = parseGoalConstraints('Fall 2027 인턴십 때문에 한 학기 쉬고 싶어. 졸업은 최대한 안 늦추고, 마지막 두 학기는 Fairfax에서 보내고 싶어.')
  expect(c.leaveTerms).toEqual(['Fall 2027'])
  expect(c.lastN).toEqual({ n: 2, campus: 'Fairfax' })
  expect(c.fairfaxTerms).toEqual([])
})

test('Korean spellings of terms and campus', () => {
  const c = parseGoalConstraints('2027년 가을 학기는 휴학하고 싶어요. 졸업 전 마지막 2학기는 페어팩스에서 듣고 싶어요.')
  expect(c.leaveTerms).toEqual(['Fall 2027'])
  expect(c.lastN).toEqual({ n: 2, campus: 'Fairfax' })
})

test('English goal and credits per term', () => {
  const c = parseGoalConstraints('I want to graduate on time and spend my last two semesters at Fairfax. I would like at most 15 credits a term.')
  expect(c.lastN).toEqual({ n: 2, campus: 'Fairfax' })
  expect(c.perTermCredits).toBe(15)
  expect(parseGoalConstraints('Take my final semester at Songdo.').lastN).toEqual({ n: 1, campus: 'Songdo' })
})

test('leave ranges expand to regular terms; the return term is not a leave term', () => {
  expect(parseGoalConstraints('군휴학 2027년 가을부터 2028년 봄까지 가고 2028 가을에 복학해요').leaveTerms).toEqual(['Fall 2027', 'Spring 2028'])
  expect(parseGoalConstraints('I will take leave in Fall 2027 and return in Spring 2028').leaveTerms).toEqual(['Fall 2027'])
})

test('no campus word or no leave word means no constraint (never guess)', () => {
  expect(parseGoalConstraints('마지막 두 학기를 잘 마무리하고 싶어요').lastN).toBeUndefined()
  expect(parseGoalConstraints('Fall 2027 계획이 궁금해요').leaveTerms).toEqual([])
  expect(parseGoalConstraints('학기당 12학점 안팎으로 듣고 싶어요').perTermCredits).toBe(12)
})

test('model-echoed constraints are cleaned and merged with the goal parse', () => {
  const echoed = cleanModelConstraints({ leaveTerms: ['fall 2027', 'nonsense', 5], fairfaxTerms: ['Spring 2029'], lastNTermsCampus: { n: 2, campus: 'fairfax' } })
  expect(echoed.leaveTerms).toEqual(['Fall 2027'])
  expect(echoed.lastN).toEqual({ n: 2, campus: 'Fairfax' })
  const merged = mergeConstraints(parseGoalConstraints('Spring 2028 휴학'), echoed)
  expect(merged.leaveTerms).toEqual(['Fall 2027', 'Spring 2028'])
  expect(merged.fairfaxTerms).toEqual(['Spring 2029'])
  expect(merged.lastN).toEqual({ n: 2, campus: 'Fairfax' })
  expect(cleanModelConstraints('x')).toEqual({})
  expect(cleanModelConstraints({ lastNTermsCampus: { n: 99, campus: 'Mars' } }).lastN).toBeUndefined()
})

test('military service without a length assumes three consecutive leave terms from the stated start', () => {
  const c = parseGoalConstraints('2027년 가을에 군대 가요. 졸업은 안 늦추고 싶어요.')
  expect(c.leaveTerms).toEqual(['Fall 2027', 'Spring 2028', 'Fall 2028'])
  expect(c.military).toEqual({ terms: 3, assumed: true, start: 'Fall 2027' })
  const en = parseGoalConstraints('I will join the military in Fall 2027.')
  expect(en.leaveTerms).toEqual(['Fall 2027', 'Spring 2028', 'Fall 2028'])
  expect(en.military?.assumed).toBe(true)
})

test('"내년 1학기 후 군 입대" starts the leave in the term after the named one', () => {
  const c = parseGoalConstraints('다음 학기 과목도 궁금하고 내년 1학기 후 군 입대 예정이에요. 마지막 두 학기는 Fairfax로 가고 싶어요.', { asOf: '2026-12-06' })
  expect(c.military).toEqual({ terms: 3, assumed: true, start: 'Fall 2027' })
  expect(c.leaveTerms).toEqual(['Fall 2027', 'Spring 2028', 'Fall 2028'])
  expect(c.lastN).toEqual({ n: 2, campus: 'Fairfax' })
})

test('a stated service length wins over the default', () => {
  expect(parseGoalConstraints('2027년 가을에 입대하고 복무 기간은 18개월이에요').military).toEqual({ terms: 3, assumed: false, start: 'Fall 2027' })
  expect(parseGoalConstraints('2027년 가을 입대, 21개월 복무').leaveTerms).toEqual(['Fall 2027', 'Spring 2028', 'Fall 2028', 'Spring 2029'])
  expect(parseGoalConstraints('2027년 가을에 입대해서 1년 반 동안 군 복무해요').military?.terms).toBe(3)
  expect(parseGoalConstraints('2027년 가을에 입대, 두 학기 동안 휴학').leaveTerms).toEqual(['Fall 2027', 'Spring 2028'])
  expect(parseGoalConstraints('Military service in Fall 2027 for 12 months').leaveTerms).toEqual(['Fall 2027', 'Spring 2028'])
  // an explicit range is the duration
  const range = parseGoalConstraints('군휴학 2027년 가을부터 2028년 봄까지')
  expect(range.leaveTerms).toEqual(['Fall 2027', 'Spring 2028'])
  expect(range.military?.assumed).toBe(false)
})

test('"1년 후 입대" is a start date, not a duration', () => {
  expect(parseGoalConstraints('1년 후 입대할 거예요').military).toEqual({ terms: 3, assumed: true })
})

test('military without any term borrows the start from the leave term the model understood', () => {
  const g = parseGoalConstraints('군대 가기 전에 졸업 요건을 정리하고 싶어요')
  expect(g.leaveTerms).toEqual([])
  const merged = mergeConstraints(g, { leaveTerms: ['Fall 2027'] })
  expect(merged.leaveTerms).toEqual(['Fall 2027', 'Spring 2028', 'Fall 2028'])
  expect(merged.military).toEqual({ terms: 3, assumed: true, start: 'Fall 2027' })
})

test('non-military leave is unchanged', () => {
  const c = parseGoalConstraints('2027년 가을 학기는 휴학하고 싶어요.')
  expect(c.leaveTerms).toEqual(['Fall 2027'])
  expect(c.military).toBeUndefined()
})
