import { describe, expect, test } from 'vitest'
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

/* ---------- when does the leave start? ---------- */

const OPTS = { asOf: '2026-12-06', nextTerm: 'Spring 2027' }

test('"내년 1학기를 마치고 군대에 가려고" leaves AFTER Spring 2027, so next term keeps its courses', () => {
  const goal = '다음 학기에 어떤 과목을 듣는 게 가장 좋을까? 내년 1학기를 마치고 군대에 가려고 하는데 졸업 계획을 어떻게 세워야 할까? 마지막 두 학기는 Fairfax에서 보내고 싶어.'
  const c = parseGoalConstraints(goal, OPTS)
  expect(c.military).toEqual({ terms: 3, assumed: true, start: 'Fall 2027' })
  expect(c.leaveTerms).toEqual(['Fall 2027', 'Spring 2028', 'Fall 2028'])
  expect(c.leaveTerms).not.toContain('Spring 2027')
  expect(c.lastN).toEqual({ n: 2, campus: 'Fairfax' })
})

test.each([
  ['내년 1학기를 마치고 군대 가요', 'Fall 2027'],
  ['내년 1학기 끝나고 입대합니다', 'Fall 2027'],
  ['내년 1학기 이후 군 입대 예정', 'Fall 2027'],
  ['내년 1학기 후에 군대에 갑니다', 'Fall 2027'],
  ['내년 1학기 마친 뒤 입대', 'Fall 2027'],
  ['내년 2학기를 마치고 군대 가요', 'Spring 2028'],
  ['2027년 1학기를 마치고 입대해요', 'Fall 2027'],
  ['다음 학기를 마치고 군대에 가요', 'Fall 2027'],
  ['올해 2학기를 끝내고 입대', 'Spring 2027'],
  ['I will enlist in the military after Spring 2027', 'Fall 2027'],
  ['Military service after finishing Fall 2027', 'Spring 2028'],
  ['Going to the army, after Spring 2027 ends', 'Fall 2027'],
])('leave start for "%s" is %s', (goal, start) => {
  expect(parseGoalConstraints(goal, OPTS).military?.start).toBe(start)
})

test('the leave only starts next term when the goal clearly says so', () => {
  expect(parseGoalConstraints('다음 학기부터 군 휴학할 거예요', OPTS).leaveTerms[0]).toBe('Spring 2027')
  expect(parseGoalConstraints('내년 1학기에 입대해요', OPTS).military?.start).toBe('Spring 2027')
  expect(parseGoalConstraints('I will leave for the military in Spring 2027', OPTS).military?.start).toBe('Spring 2027')
  // no term in the military sentence: nothing is guessed
  expect(parseGoalConstraints('다음 학기에 뭘 들을까요? 나중에 군대도 가야 해요.', OPTS).leaveTerms).toEqual([])
})

test('the "after" term wins over an unrelated "다음 학기" in the same sentence', () => {
  const c = parseGoalConstraints('다음 학기 수강 과목이 궁금하고 내년 1학기 마치고 군대 가요', OPTS)
  expect(c.military?.start).toBe('Fall 2027')
})

test('"after" also moves ordinary (non-military) leave', () => {
  expect(parseGoalConstraints('2027년 1학기를 마치고 한 학기 휴학할 거예요', OPTS).leaveTerms).toEqual(['Fall 2027'])
})

test('a model echo that starts the leave earlier than the goal says is ignored', () => {
  const g = parseGoalConstraints('내년 1학기를 마치고 군대에 가요', OPTS)
  const merged = mergeConstraints(g, { leaveTerms: ['Spring 2027', 'Fall 2027'] })
  expect(merged.leaveTerms).toEqual(['Fall 2027', 'Spring 2028', 'Fall 2028'])
})

test('the service length entered in the form is used when the goal states none, and the goal text wins otherwise', () => {
  const goal = '내년 1학기를 마치고 군대에 가요'
  const a = parseGoalConstraints(goal, { asOf: '2026-12-06', militaryTerms: 2 })
  expect(a.military).toMatchObject({ terms: 2, assumed: false })
  expect(a.leaveTerms).toHaveLength(2)
  expect(parseGoalConstraints(goal, { asOf: '2026-12-06' }).military).toMatchObject({ terms: 3, assumed: true })
  expect(parseGoalConstraints('2027년 가을에 입대해서 두 학기 동안 휴학', { asOf: '2026-12-06', militaryTerms: 4 }).military).toMatchObject({ terms: 2, assumed: false })
})

test('registered next-term courses are read from the note; waitlisted ones are not', () => {
  const c = parseGoalConstraints('Spring 2027 등록: MATH 203, ENGH 201, CDS 302 (9학점), COS 301은 대기 중.', { asOf: '2026-12-07' })
  expect(c.registered).toEqual(['MATH 203', 'ENGH 201', 'CDS 302'])
  expect(parseGoalConstraints('I enrolled in STAT 250 and CS 110', { asOf: '2026-12-07' }).registered).toEqual(['STAT 250', 'CS 110'])
  expect(parseGoalConstraints('CDS 302 듣고 싶어요', { asOf: '2026-12-07' }).registered ?? []).toEqual([])
})

describe('quick answers joined with commas stay separate', () => {
  const at = { asOf: '2026-12-08', nextTerm: 'Spring 2027' }
  test('"Fairfax 갈 계획 없음" does not make the next term a Fairfax term', () => {
    expect(parseGoalConstraints('Spring 2027에 평소대로 수강, Fairfax 갈 계획 없음.', at).fairfaxTerms).toEqual([])
    expect(parseGoalConstraints('Spring 2027 is normal, no plan to go to Fairfax.', at).fairfaxTerms).toEqual([])
  })
  test('a Fairfax term in its own clause is the only Fairfax term', () => {
    expect(parseGoalConstraints('Spring 2027에 평소대로 수강, Fall 2029에 Fairfax.', at).fairfaxTerms).toEqual(['Fall 2029'])
    expect(parseGoalConstraints('Fall 2029, Spring 2030에 Fairfax', at).fairfaxTerms).toEqual(['Fall 2029', 'Spring 2030'])
  })
  test('a leave and a later Fairfax term are not read as one long leave', () => {
    const c = parseGoalConstraints('Spring 2027부터 2학기 휴학, Fall 2029에 Fairfax.', at)
    expect(c.leaveTerms).toEqual(['Spring 2027'])
    expect(c.fairfaxTerms).toEqual(['Fall 2029'])
  })
  test('military service and a later Fairfax term', () => {
    const c = parseGoalConstraints('Fall 2027부터 군복무로 3학기 휴학, Fall 2029에 Fairfax.', at)
    expect(c.leaveTerms).toEqual(['Fall 2027', 'Spring 2028', 'Fall 2028'])
    expect(c.fairfaxTerms).toEqual(['Fall 2029'])
  })
})

test('internship as a goal is not a term away', () => {
  const o = { asOf: '2026-12-08', nextTerm: 'Spring 2027' }
  expect(parseGoalConstraints('Spring 2027에 평소대로 수강, 마지막 2학기는 Fairfax, 취업·인턴 준비.', o).leaveTerms).toEqual([])
  expect(parseGoalConstraints('Fall 2030에 Fairfax에서 미국 인턴(CPT)을 꼭 하고 싶어요.', o).leaveTerms).toEqual([])
  expect(parseGoalConstraints('Study in Spring 2027 and prepare for internships.', o).leaveTerms).toEqual([])
  // a real internship term away still counts
  expect(parseGoalConstraints('Spring 2028부터 1학기 인턴(수업 없음).', o).leaveTerms).toEqual(['Spring 2028'])
})
