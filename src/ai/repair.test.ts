import { expect, test } from 'vitest'
import { parseGoalConstraints } from './constraints'
import { buildRepairRequest } from './repair'
import { completePlan, freeCodes, sem, strat, syntheticProfile } from './testkit'
import { validateStrategies } from './validate'

const profile = syntheticProfile()
const constraints = parseGoalConstraints('Fall 2027 인턴십 때문에 한 학기 쉬고 싶어. 졸업은 최대한 안 늦추고, 마지막 두 학기는 Fairfax에서 보내고 싶어.')

const tailPlan = (id: string) => completePlan(id, (t) => (t === 'Spring 2030' || t === 'Fall 2029' ? 'Fairfax' : 'Songdo'), 'Fall 2027')

function shortStrategy() {
  return strat('A', [
    sem('Spring 2027', 'Songdo', 'study', freeCodes(5)),
    sem('Fall 2027', 'Other', 'leave', []),
    sem('Spring 2028', 'Songdo', 'study', ['ECON 400', 'ECON 330', 'FREE 300', 'FREE 301', 'FREE 302']),
  ])
}

test('prescribes the exact terms, credits and campus to append', () => {
  const report = validateStrategies(profile, [shortStrategy(), tailPlan('B')], { constraints })
  const rr = buildRepairRequest(profile, report, constraints)!
  expect(rr.targetIds).toEqual(['A'])
  // 120 - (30 earned + 12 in progress + 30 planned) = 48 credits, spread over four regular terms; the last two are Fairfax
  expect(rr.issues).toContain('[A] ACTION append exactly these terms after Spring 2028: Fall 2028 (Songdo, study, 12 cr); Spring 2029 (Songdo, study, 12 cr); Fall 2029 (Fairfax, study, 12 cr); Spring 2030 (Fairfax, study, 12 cr).')
  expect(rr.issues.join('\n')).toMatch(/\+48 cr total/)
  expect(rr.issues.join('\n')).toMatch(/Unplanned requirement courses to use first: ECON 399, ECON 322/)
  expect(rr.request).toMatch(/Return ONLY strategy A, with ONLY the semesters you changed or added/)
  expect(rr.request).toMatch(/leave .*Fall 2027/)
  for (const line of rr.issues) expect(line.length).toBeLessThanOrEqual(240)
})

test('a requested leave term that falls inside the appended range is listed as leave, not counted', () => {
  const c = { ...constraints, leaveTerms: ['Fall 2028'] }
  const report = validateStrategies(profile, [shortStrategy(), tailPlan('B')], { constraints: c })
  const line = buildRepairRequest(profile, report, c)!.issues.find((l) => l.includes('append exactly'))!
  expect(line).toContain('Fall 2028 (leave, no courses); Spring 2029 (Songdo, study, 12 cr)')
})

test('names the duplicate to replace with an unused code of the right level', () => {
  const dup = completePlan('A')
  dup.semesters[3]!.courses[0] = { code: 'FREE 300', credits: 3, why: '', satisfies: [] }
  dup.semesters[4]!.courses[0] = { code: 'ECON 400', credits: 3, why: '', satisfies: [] }
  dup.semesters[5]!.courses[0] = { code: 'ECON 400', credits: 3, why: '', satisfies: [] }
  const report = validateStrategies(profile, [dup, completePlan('B')])
  const rr = buildRepairRequest(profile, report, constraints)!
  const lines = rr.issues.join('\n')
  expect(lines).toMatch(/ACTION replace the duplicate FREE 300 in Fall 2028 with FREE 3\d\d; keep the same credits\./)
  expect(lines).toMatch(/ACTION replace the duplicate ECON 400 in Fall 2029 with a different course .* or FREE 3\d\d; keep the same credits\./)
})

test('campus violations name the terms to relabel; a clean plan needs no repair', () => {
  const bad = completePlan('A', () => 'Songdo')
  const report = validateStrategies(profile, [bad, completePlan('B', () => 'Fairfax')], { constraints: { ...constraints, leaveTerms: [] } })
  expect(buildRepairRequest(profile, report, { ...constraints, leaveTerms: [] })!.issues).toEqual(['[A] ACTION set campus "Fairfax" on: Spring 2029, Fall 2029.'])
  const clean = validateStrategies(profile, [completePlan('A'), completePlan('B')])
  expect(buildRepairRequest(profile, clean, constraints)).toBeNull()
})

test('a single strategy asks for exactly one new strategy with the next free id', () => {
  const report = validateStrategies(profile, [completePlan('A')])
  const rr = buildRepairRequest(profile, report, constraints)!
  expect(rr.targetIds).toEqual(['B'])
  expect(rr.issues[0]).toMatch(/^\[all\] ACTION add ONE new strategy, id "B"/)
})

test('pattern pseudo-codes like "ECON 3XX" are replaced with real codes or an unused placeholder', () => {
  const s = completePlan('A')
  s.semesters[2]!.courses[0] = { code: 'ECON 3XX', credits: 3, why: '', satisfies: [] }
  const rr = buildRepairRequest(profile, validateStrategies(profile, [s, completePlan('B')]), constraints)!
  expect(rr.issues[0]).toMatch(/^\[A\] ACTION replace "ECON 3XX" in Spring 2028 with a real course code \(e\.g\. ECON 330, ECON 399, ECON 322\) or FREE 3\d\d; same credits\.$/)
})
