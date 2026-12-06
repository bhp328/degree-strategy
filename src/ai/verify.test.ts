import { expect, test } from 'vitest'
import { prereqMapFor, resolveProgram } from './knowledge'
import type { AiFinding, Claim } from './schema'
import { sem, strat, syntheticProfile } from './testkit'
import { codesInText, claimsUnmetPrereq, verifyAiText } from './verify'

const profile = syntheticProfile()
const programId = resolveProgram(profile.student)?.id
const prereqs = prereqMapFor(programId).map
const finding = (title: string, detail: string, extra: Partial<AiFinding> = {}): AiFinding => ({ kind: 'risk', title, detail, basis: 'audit', severity: 'medium', ...extra })
const plan = strat('A', [sem('Spring 2027', 'Songdo', 'study', ['ECON 322', 'ECON 345'])])
const run = (findings: AiFinding[], strategies = [plan], policyIds: string[] = ['fairfax-two-semester-rule']) =>
  verifyAiText({ profile, findings, strategies, policyIds, programId, prereqs, probeTerm: 'Spring 2027' })

test('finds course codes and unmet-prerequisite wording in Korean and English', () => {
  expect(codesInText('MATH 113 선행조건 미이수, ECON306과 FREE 300')).toEqual(['MATH 113', 'ECON 306'])
  expect(claimsUnmetPrereq('ECON 306 선행조건 미이수')).toBe(true)
  expect(claimsUnmetPrereq('The prerequisite ECON 306 has not been completed')).toBe(true)
  expect(claimsUnmetPrereq('ECON 306 선행조건을 모두 충족했어요')).toBe(false)
})

test('a prerequisite-unmet claim about a course the student already passed is dropped', () => {
  // the transcript shows ECON 306 with an A
  const out = run([finding('ECON 306 선행조건 미이수', 'ECON 306을 듣기 전에 선행 과목을 이수해야 해요.', { basis: 'official' }), finding('GPA 주의', '학기 GPA가 낮아지면 위험해요.')])
  expect(out.findings.map((f) => f.title)).toEqual(['GPA 주의'])
  expect(out.dropped).toEqual([{ where: 'finding', text: 'ECON 306 선행조건 미이수', reason: 'prereq_already_met' }])
})

test('the same holds for a course the student is taking right now, in English', () => {
  const out = run([finding('Prerequisite missing for ECON 321', 'ECON 321 prerequisite has not been completed.')])
  expect(out.findings).toEqual([])
  expect(out.dropped[0]?.reason).toBe('prereq_already_met')
})

test('a strategy risk gets the same check', () => {
  const risks: Claim[] = [{ text: 'ECON 311 선행조건을 이수하지 않았어요', basis: 'audit' }, { text: '마지막 학기 부담이 커요', basis: 'estimate' }]
  const out = run([], [{ ...plan, risks }])
  expect(out.strategies[0]?.risks.map((r) => r.text)).toEqual(['마지막 학기 부담이 커요'])
  expect(out.dropped[0]?.where).toBe('strategy A risk')
})

test('a prerequisite claim about a course the student really lacks stays', () => {
  const out = run([finding('ECON 340 선행조건 MATH 113 미이수', 'ECON 340은 MATH 113 이수 후에 들을 수 있어요.')], [{ ...plan, semesters: [sem('Spring 2027', 'Songdo', 'study', ['ECON 340'])] }])
  expect(out.findings).toHaveLength(1)
})

test('a course whose prerequisites the engine confirms as met is not reported as blocked', () => {
  // ECON 345 needs ECON 306 and ECON 311 (both passed) and STAT 250 + STAT 350 (taking)
  const out = run([finding('ECON 345 선행조건 ECON 306 미이수', 'ECON 345 수강 전에 ECON 306이 필요해요.')])
  expect(prereqs['ECON 345']).toBeDefined()
  expect(out.findings).toEqual([])
})

test('a grade-based claim is kept when the passed course has a low grade', () => {
  const low = { ...profile, attempts: profile.attempts.map((a) => (a.code === 'ECON 306' ? { ...a, grade: 'C-' } : a)) }
  const out = verifyAiText({ profile: low, findings: [finding('ECON 306 성적 부족', 'ECON 306 선행조건은 C 이상 성적이 필요한데 충족하지 못했어요.')], strategies: [plan], policyIds: [], programId, prereqs, probeTerm: 'Spring 2027' })
  expect(out.findings).toHaveLength(1)
})

test('a risk about a course that is not in the plan, the audit or the transcript is dropped', () => {
  const out = run([finding('MKTG 999 개설 위험', 'MKTG 999는 다음 학기에 열리지 않을 수 있어요.'), finding('ECON 322 개설 위험', 'ECON 322는 봄학기에 열리는지 확인이 필요해요.')])
  expect(out.findings.map((f) => f.title)).toEqual(['ECON 322 개설 위험'])
  expect(out.dropped).toEqual([{ where: 'finding', text: 'MKTG 999 개설 위험', reason: 'course_not_in_plan' }])
})

test('opportunities and text without course codes are never dropped as off-plan', () => {
  const out = run([finding('MKTG 999 부전공 기회', '관심 있다면 고려해 보세요.', { kind: 'opportunity' }), finding('휴학 영향', '휴학하면 졸업이 늦어져요.')])
  expect(out.findings).toHaveLength(2)
})

test('official needs a policy that was provided; otherwise the basis becomes confirm', () => {
  const out = run([
    finding('Fairfax 이동', '두 정규 학기가 필요해요.', { basis: 'official', ruleId: 'fairfax-two-semester-rule' }),
    finding('학점 규정', '이 규정은 공식 규정이에요.', { basis: 'official' }),
    finding('다른 규정', '규정 id가 제공된 지식에 없어요.', { basis: 'official', ruleId: 'made-up-rule' }),
    finding('본문 인용', 'fairfax-two-semester-rule 에 따라 확인해야 해요.', { basis: 'official' }),
    finding('성적표', '성적표에서 확인했어요.', { basis: 'audit' }),
  ])
  expect(out.findings.map((f) => f.basis)).toEqual(['official', 'confirm', 'confirm', 'official', 'audit'])
  expect(out.downgraded).toBe(2)
})

test('official strategy claims are checked too', () => {
  const out = run([], [{ ...plan, pros: [{ text: '규정상 가능해요', basis: 'official' }], cons: [{ text: '두 정규 학기 필요', basis: 'official', ruleId: 'fairfax-two-semester-rule' }] }])
  expect(out.strategies[0]?.pros[0]?.basis).toBe('confirm')
  expect(out.strategies[0]?.cons[0]?.basis).toBe('official')
})
