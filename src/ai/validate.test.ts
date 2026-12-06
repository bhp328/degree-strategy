import { describe, expect, test } from 'vitest'
import { parseGoalConstraints } from './constraints'
import { jsonSchemaFor, parseStrategyResponse } from './schema'
import { completePlan, freeCodes, sem, strat, syntheticProfile } from './testkit'
import { buildRepairRequest, strategyScore } from './repair'
import { validateStrategies } from './validate'

const profile = syntheticProfile()
const goal = parseGoalConstraints('Fall 2027 인턴십 때문에 한 학기 쉬고 싶어. 마지막 두 학기는 Fairfax에서 보내고 싶어.')

describe('severe rules', () => {
  test('a complete two-strategy answer has no severe issue', () => {
    const r = validateStrategies(profile, [completePlan('A'), completePlan('B')])
    expect(r.severe).toEqual([])
    expect(r.strategies[0]?.computed.graduationTerm).toBe('Fall 2029')
  })

  test('fewer than two strategies is severe', () => {
    const r = validateStrategies(profile, [completePlan('A')])
    expect(r.severe).toEqual([expect.stringMatching(/^\[all\] Only 1 strategy/)])
    expect(validateStrategies(profile, [completePlan('A')], { minStrategies: 1 }).severe).toEqual([])
  })

  test('a plan that ends before the credit targets is severe', () => {
    const short = strat('A', [sem('Spring 2027', 'Songdo', 'study', freeCodes(5))])
    const r = validateStrategies(profile, [short, completePlan('B')])
    expect(r.severe.join('\n')).toMatch(/\[A\] The plan does not reach graduation: 63 credits and \d+ upper-level credits short/)
  })

  test('a duplicate course in a plan is severe, a permitted repeat is not', () => {
    const dup = completePlan('A')
    dup.semesters[2]?.courses.push({ code: 'ECON 400', credits: 3, why: '', satisfies: [] })
    dup.semesters[3]?.courses.push({ code: 'ECON 400', credits: 3, why: '', satisfies: [] })
    expect(validateStrategies(profile, [dup, completePlan('B')]).severe.join('\n')).toMatch(/\[A\] ECON 400 is planned twice \(Spring 2028 and Fall 2028\)/)
    const repeat = completePlan('A')
    repeat.semesters[2]?.courses.push({ code: 'GAME 490', credits: 3, why: '', satisfies: [] })
    repeat.semesters[3]?.courses.push({ code: 'GAME 490', credits: 3, why: '', satisfies: [] })
    expect(validateStrategies(profile, [repeat, completePlan('B')]).severe.join('\n')).not.toMatch(/GAME 490/)
  })

  test('the last N semesters must be on the requested campus', () => {
    const bad = completePlan('A', (t) => (t === 'Fall 2029' ? 'Fairfax' : 'Songdo'))
    const r = validateStrategies(profile, [bad, completePlan('B', () => 'Fairfax')], { constraints: { ...goal, leaveTerms: [] } })
    expect(r.severe).toEqual([expect.stringMatching(/^\[A\] The last 2 study terms must be on Fairfax .* Spring 2029 is on Songdo/)])
    const ok = completePlan('A', (t) => (t === 'Fall 2029' || t === 'Spring 2029' ? 'Fairfax' : 'Songdo'))
    expect(validateStrategies(profile, [ok, completePlan('B', () => 'Fairfax')], { constraints: { ...goal, leaveTerms: [] } }).severe).toEqual([])
  })

  test('summer terms do not count as one of the last N semesters', () => {
    const a = completePlan('A', (t) => (t === 'Fall 2029' || t === 'Spring 2029' ? 'Fairfax' : 'Songdo'))
    a.semesters.push(sem('Summer 2030', 'Songdo', 'summer', []))
    expect(validateStrategies(profile, [a, completePlan('B', () => 'Fairfax')], { constraints: { ...goal, leaveTerms: [] } }).severe).toEqual([])
  })

  test('a requested leave term planned as a study term is severe; a leave row with courses is emptied by code', () => {
    const study = completePlan('A', () => 'Fairfax')
    const r = validateStrategies(profile, [study, completePlan('B', () => 'Fairfax')], { constraints: { leaveTerms: ['Fall 2027'], fairfaxTerms: [] } })
    expect(r.severe.join('\n')).toMatch(/\[A\] Fall 2027 must be a leave term .* planned as "study"/)
    const withCourses = completePlan('C', () => 'Fairfax', 'Fall 2027')
    withCourses.semesters[1] = { ...withCourses.semesters[1]!, courses: [{ code: 'FREE 399', credits: 3, why: '', satisfies: [] }] }
    const r2 = validateStrategies(profile, [withCourses, completePlan('D', () => 'Fairfax', 'Fall 2027')], { constraints: { leaveTerms: ['Fall 2027'], fairfaxTerms: [] } })
    expect(r2.strategies[0]?.strategy.semesters[1]?.courses).toEqual([])
    expect(r2.severe).toEqual([])
  })

  test('an omitted leave term inside the plan range is inserted by code', () => {
    const noRow = completePlan('A', () => 'Fairfax')
    noRow.semesters = noRow.semesters.filter((m) => m.term !== 'Fall 2027')
    const r = validateStrategies(profile, [noRow, completePlan('B')], { constraints: { leaveTerms: ['Fall 2027'], fairfaxTerms: [] }, minStrategies: 1 })
    expect(r.strategies[0]?.strategy.semesters.find((m) => m.term === 'Fall 2027')).toMatchObject({ kind: 'leave', campus: 'None', courses: [] })
  })

  test('explicit Fairfax terms are checked', () => {
    const r = validateStrategies(profile, [completePlan('A'), completePlan('B')], { constraints: { leaveTerms: [], fairfaxTerms: ['Fall 2028'] } })
    expect(r.severe.join('\n')).toMatch(/Fall 2028 must be on the Fairfax campus/)
  })
})

describe('normalisation', () => {
  test('leave and intern terms never show "Other"; study terms inherit the previous campus', () => {
    const s = strat('A', [
      sem('Spring 2027', 'Songdo', 'study', ['ECON 400']),
      sem('Fall 2027', 'Other', 'intern', []),
      sem('Spring 2028', 'Other', 'study', ['ECON 330']),
      sem('Fall 2028', 'Fairfax', 'leave', []),
    ])
    const [v] = validateStrategies(profile, [s], { minStrategies: 1 }).strategies
    expect(v?.strategy.semesters.map((m) => m.campus)).toEqual(['Songdo', 'None', 'Songdo', 'None'])
  })

  test('strategies with no courses at all are dropped', () => {
    const r = validateStrategies(profile, [completePlan('A'), strat('B', [sem('Spring 2027', 'Songdo', 'study', [])])])
    expect(r.dropped).toEqual(['B'])
    expect(r.strategies.map((v) => v.strategy.id)).toEqual(['A'])
  })

  test('FREE placeholders that claim a requirement get a warning, not an error', () => {
    const s = completePlan('A')
    s.semesters[0]!.courses[0] = { code: 'FREE 300', credits: 3, why: 'x', satisfies: ['Economics Electives'] }
    const [v] = validateStrategies(profile, [s], { minStrategies: 1 }).strategies
    expect(v?.issues.find((i) => i.kind === 'placeholder_for_requirement')?.severity).toBe('warning')
    expect(v?.issues.find((i) => i.kind === 'placeholder_credits')?.message).toMatch(/^90 credits/)
  })
})

describe('schema compatibility', () => {
  const body = (extra: object, campus = 'Other') => JSON.stringify({ understanding: 'u', findings: [], strategies: [{ id: 'A', name: 'a', thesis: 't', semesters: [{ term: 'Spring 2027', campus, kind: 'leave', courses: [] }], graduationTermClaim: '' }], recommendation: { strategyId: 'A', why: '' }, nextActions: [], advisorQuestions: [], ...extra })

  test('responses without constraints still parse; free-text campus is normalised', () => {
    const r = parseStrategyResponse(body({}, 'fairfax campus'))
    expect(r.ok && r.data.constraints).toBeUndefined()
    expect(r.ok && r.data.strategies[0]?.semesters[0]?.campus).toBe('Fairfax')
    expect(parseStrategyResponse(body({}, 'Other')).ok).toBe(true)
  })

  test('constraints are kept when valid and dropped when malformed', () => {
    const good = parseStrategyResponse(body({ constraints: { leaveTerms: ['fall 2027'], lastNTermsCampus: { n: 2, campus: 'Fairfax' } } }))
    expect(good.ok && good.data.constraints).toEqual({ leaveTerms: ['Fall 2027'], lastNTermsCampus: { n: 2, campus: 'Fairfax' } })
    const bad = parseStrategyResponse(body({ constraints: { leaveTerms: 'soon', lastNTermsCampus: 'two' } }))
    expect(bad.ok && bad.data.constraints).toBeUndefined()
  })
})

/* ---------- last-term sanity and language ---------- */

const kinds = (s: ReturnType<typeof strat>, ctx = {}) => validateStrategies(profile, [s], { minStrategies: 1, ...ctx }).strategies[0]!.issues.map((i) => `${i.severity}:${i.kind}${i.term ? `@${i.term}` : ''}`)

test('warns (not an error) when one of the last two terms has more than six courses', () => {
  const plan = strat('A', [sem('Spring 2027', 'Songdo', 'study', freeCodes(5)), sem('Fall 2027', 'Songdo', 'study', freeCodes(7, false))])
  const got = kinds(plan)
  expect(got).toContain('warning:last_term_overload@Fall 2027')
  expect(got.filter((k) => k.startsWith('error:last_term'))).toEqual([])
  expect(kinds(strat('A', [sem('Spring 2027', 'Songdo', 'study', freeCodes(5)), sem('Fall 2027', 'Songdo', 'study', freeCodes(6, false))]))).not.toContain('warning:last_term_overload@Fall 2027')
})

test('warns when the last term holds only 100-level filler while upper-level credits are short', () => {
  const plan = strat('A', [sem('Spring 2027', 'Songdo', 'study', freeCodes(5)), sem('Fall 2027', 'Songdo', 'study', ['FREE 100', 'FREE 101', 'ENGH 100'])])
  expect(kinds(plan)).toContain('warning:last_term_filler@Fall 2027')
  const mixed = strat('A', [sem('Spring 2027', 'Songdo', 'study', freeCodes(5)), sem('Fall 2027', 'Songdo', 'study', ['FREE 100', 'FREE 300'])])
  expect(kinds(mixed).some((k) => k.startsWith('warning:last_term_filler'))).toBe(false)
})

test('earlier terms are not judged by the last-term rules', () => {
  const plan = strat('A', [sem('Spring 2027', 'Songdo', 'study', freeCodes(7)), sem('Fall 2027', 'Songdo', 'study', freeCodes(5, false)), sem('Spring 2028', 'Songdo', 'study', freeCodes(5, false))])
  expect(kinds(plan).some((k) => k.endsWith('@Spring 2027') && k.includes('last_term'))).toBe(false)
})

test('Korean goal: English strategy text is a warning, Korean text is not', () => {
  const eng = { ...strat('A', [sem('Spring 2027', 'Songdo', 'study', freeCodes(5))]), name: 'Fast Track', thesis: 'Finish early' }
  expect(kinds(eng, { lang: 'ko' })).toContain('warning:language_mismatch')
  expect(kinds(eng, { lang: 'en' })).not.toContain('warning:language_mismatch')
  expect(kinds({ ...eng, name: '빠른 졸업형', thesis: '일찍 졸업해요' }, { lang: 'ko' })).not.toContain('warning:language_mismatch')
  const claim = { ...eng, name: '안정형', thesis: '', cons: [{ text: 'Takes longer', basis: 'estimate' as const }] }
  expect(kinds(claim, { lang: 'ko' })).toContain('warning:language_mismatch')
})

/* ---------- summer limit, light last terms ---------- */

test('a summer term above 12 credits is a severe issue with a concrete instruction', () => {
  const plan = strat('A', [sem('Spring 2027', 'Songdo', 'study', freeCodes(5)), sem('Summer 2027', 'Songdo', 'summer', freeCodes(5, false)), sem('Fall 2027', 'Songdo', 'study', freeCodes(5, false))])
  const r = validateStrategies(profile, [plan], { minStrategies: 1 })
  expect(r.severe.join('\n')).toMatch(/\[A\] Summer 2027 is a summer term with 15 credits; Mason Korea summer allows at most 12.*Cut Summer 2027 to at most 12 credits/)
  const ok = strat('A', [sem('Spring 2027', 'Songdo', 'study', freeCodes(5)), sem('Summer 2027', 'Songdo', 'summer', freeCodes(4, false))])
  expect(validateStrategies(profile, [ok], { minStrategies: 1 }).severe.join('\n')).not.toMatch(/summer term with/)
})

test('the repair request tells the model to cut an overloaded summer', () => {
  const plan = strat('A', [sem('Spring 2027', 'Songdo', 'study', freeCodes(5)), sem('Summer 2027', 'Songdo', 'summer', freeCodes(6, false)), sem('Fall 2027', 'Songdo', 'study', freeCodes(5, false))])
  const report = validateStrategies(profile, [plan], { minStrategies: 1 })
  const rr = buildRepairRequest(profile, report, parseGoalConstraints('plain goal'))!
  expect(rr.issues.join('\n')).toMatch(/Cut Summer 2027 to at most 12 credits/)
})

test('two light last terms while upper-level credits are missing is a warning', () => {
  const plan = strat('A', [sem('Spring 2027', 'Songdo', 'study', freeCodes(5)), sem('Fall 2027', 'Songdo', 'study', ['FREE 100', 'FREE 101', 'FREE 102']), sem('Spring 2028', 'Songdo', 'study', ['FREE 103', 'FREE 104', 'FREE 105'])])
  const issues = validateStrategies(profile, [plan], { minStrategies: 1 }).strategies[0]!.issues
  expect(issues.find((i) => i.kind === 'last_terms_light')).toMatchObject({ severity: 'warning' })
  const full = strat('A', [sem('Spring 2027', 'Songdo', 'study', freeCodes(5)), sem('Fall 2027', 'Songdo', 'study', ['FREE 100', 'FREE 101', 'FREE 102', 'FREE 103']), sem('Spring 2028', 'Songdo', 'study', ['FREE 104', 'FREE 105', 'FREE 106', 'FREE 107'])])
  expect(validateStrategies(profile, [full], { minStrategies: 1 }).strategies[0]!.issues.some((i) => i.kind === 'last_terms_light')).toBe(false)
})

test('upper-level shortfall is prioritised: it weighs double in the score and gets a PRIORITY line', () => {
  const plan = strat('A', [sem('Spring 2027', 'Songdo', 'study', ['FREE 100', 'FREE 101', 'FREE 102', 'FREE 103', 'FREE 104', 'FREE 105', 'FREE 106', 'FREE 107', 'FREE 108', 'FREE 109', 'FREE 110', 'FREE 111'])])
  const v = validateStrategies(profile, [plan], { minStrategies: 1 }).strategies[0]!
  expect(strategyScore(v)).toBeGreaterThanOrEqual(v.computed.creditsShortfall + v.computed.upperShortfall * 2)
  const rr = buildRepairRequest(profile, validateStrategies(profile, [plan], { minStrategies: 1 }), parseGoalConstraints('plain goal'))!
  expect(rr.issues.join('\n')).toMatch(/PRIORITY upper-level: \d+ cr numbered 300\+ are still missing/)
})

test('a model cannot mark its own courses as code-filled, and the schema it sees has no such field', () => {
  const raw = JSON.stringify({ understanding: 'u', findings: [], strategies: [{ id: 'A', name: 'a', thesis: 't', semesters: [{ term: 'Spring 2027', campus: 'Songdo', kind: 'study', courses: [{ code: 'ECON 306', credits: 3, why: '', satisfies: [], source: 'code-fill' }] }], pros: [], cons: [], risks: [], graduationTermClaim: '' }], recommendation: { strategyId: 'A', why: '' }, nextActions: [], advisorQuestions: [] })
  const r = parseStrategyResponse(raw)
  expect(r.ok && r.data.strategies[0]?.semesters[0]?.courses[0]).not.toHaveProperty('source')
  expect(JSON.stringify(jsonSchemaFor('strategy'))).not.toContain('code-fill')
  expect(JSON.stringify(jsonSchemaFor('revise'))).not.toContain('code-fill')
})
