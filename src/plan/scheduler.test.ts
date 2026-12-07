import { describe, expect, test } from 'vitest'
import { emptyConstraints, type GoalConstraints } from '../ai/constraints.ts'
import { knownProgramCodes, prereqMapFor, resolveProgram } from '../ai/knowledge.ts'
import { syntheticProfile } from '../ai/testkit.ts'
import { validateStrategies } from '../ai/validate.ts'
import { candidates, metricsOf, requirementSlots, schedule, POLICIES, type ScheduleInput } from './scheduler.ts'

const profile = syntheticProfile()
const programId = resolveProgram(profile.student)?.id
const prereqs = prereqMapFor(programId).map
const input = (c: Partial<GoalConstraints> = {}): ScheduleInput => ({
  profile,
  constraints: { ...emptyConstraints(), ...c },
  prereqs,
  startTerm: 'Spring 2026',
  studentCampus: 'Fairfax',
  lang: 'ko',
  programCodes: knownProgramCodes(programId),
})
const credits = (rows: { courses: { credits: number }[] }[]) => rows.reduce((n, m) => n + m.courses.reduce((k, c) => k + c.credits, 0), 0)

describe('requirementSlots', () => {
  test('names the open audit courses, never a course already passed or in progress', () => {
    const slots = requirementSlots(input())
    const codes = slots.map((s) => s.code)
    expect(codes).toContain('ECON 330')
    // ECON 321 is in progress and satisfies the "1 of ECON 321/322" rule
    expect(codes).not.toContain('ECON 321')
    expect(codes).not.toContain('ECON 322')
    const taken = new Set(profile.attempts.map((a) => a.code))
    for (const s of slots) if (!s.code.startsWith('FREE')) expect(taken.has(s.code)).toBe(false)
    expect(new Set(codes).size).toBe(codes.length)
  })
})

describe('schedule', () => {
  test('every policy passes code validation: 120/45, no duplicates, prerequisites, load caps', () => {
    for (const p of Object.values(POLICIES)) {
      const rows = schedule(input(), p)
      const r = validateStrategies(profile, [{ id: 'a', name: 'a', thesis: '', semesters: rows, pros: [], cons: [], risks: [], graduationTermClaim: '' }, { id: 'b', name: 'b', thesis: '', semesters: schedule(input(), POLICIES.fast), pros: [], cons: [], risks: [], graduationTermClaim: '' }], { programId, constraints: emptyConstraints(), studentCampus: 'Fairfax', earliestTerm: 'Spring 2026' })
      expect(r.severe, p.id).toEqual([])
      for (const m of rows) expect(m.courses.reduce((n, c) => n + c.credits, 0)).toBeLessThanOrEqual(m.kind === 'summer' ? p.summer : 18)
    }
  })

  test('leave terms stay empty and the plan still reaches the credit total', () => {
    const plain = schedule(input(), POLICIES.standard)
    const rows = schedule(input({ leaveTerms: ['Fall 2026', 'Spring 2027'] }), POLICIES.standard)
    expect(rows.find((m) => m.term === 'Fall 2026')).toMatchObject({ kind: 'leave', courses: [] })
    expect(credits(rows)).toBe(credits(plain))
    expect(metricsOf(rows).graduationTerm > metricsOf(plain).graduationTerm || metricsOf(rows).terms === metricsOf(plain).terms).toBe(true)
  })

  test('no summer next to a leave term', () => {
    const rows = schedule(input({ leaveTerms: ['Fall 2026', 'Spring 2027', 'Fall 2027'] }), POLICIES.fast)
    expect(rows.map((m) => m.term)).not.toContain('Summer 2027')
    expect(rows.map((m) => m.term)).not.toContain('Summer 2026')
  })

  test('last two terms on Fairfax', () => {
    const rows = schedule(input({ lastN: { n: 2, campus: 'Fairfax' } }), POLICIES.standard).filter((m) => m.kind === 'study')
    expect(rows.slice(-2).map((m) => m.campus)).toEqual(['Fairfax', 'Fairfax'])
  })
})

describe('stated loads and capped terms', () => {
  test('the goal plan never goes over the stated load, even when merging a short last term', () => {
    for (const load of [12, 15]) {
      const rows = schedule(input({ perTermCredits: load, leaveTerms: ['Fall 2026'], lastN: { n: 2, campus: 'Fairfax' } }), POLICIES.goal)
      for (const m of rows) if (m.kind === 'study') expect(m.courses.reduce((n, c) => n + c.credits, 0)).toBeLessThanOrEqual(load)
    }
  })

  test('an internship term with classes holds at most its cap', () => {
    const rows = schedule({ ...input(), termCaps: { 'Fall 2026': 6 } }, POLICIES.standard)
    const fall = rows.find((m) => m.term === 'Fall 2026')
    expect(fall?.kind).toBe('study')
    expect(fall?.courses.reduce((n, c) => n + c.credits, 0)).toBeLessThanOrEqual(6)
  })
})

describe('candidates', () => {
  test('3+ distinct plans; fast graduates no later than light', () => {
    const list = candidates(input())
    expect(list.length).toBeGreaterThanOrEqual(3)
    const by = Object.fromEntries(list.map((c) => [c.policy, c.metrics]))
    if (by.fast && by.light) expect(by.fast.terms).toBeLessThanOrEqual(by.light.terms)
    expect(new Set(list.map((c) => c.strategy.id)).size).toBe(list.length)
  })

  test('a stated per-term load becomes its own option', () => {
    const list = candidates(input({ perTermCredits: 13 }))
    expect(list.some((c) => c.policy === 'goal')).toBe(true)
  })
})

test('a stated load is a ceiling for every plan, not just the goal plan', () => {
  for (const c of candidates(input({ perTermCredits: 15, lastN: { n: 2, campus: 'Fairfax' } }))) {
    for (const m of c.strategy.semesters.filter((x) => x.kind !== 'summer')) expect(credits([m]), `${c.policy} ${m.term}`).toBeLessThanOrEqual(15)
  }
})

test('a Fairfax request makes the other terms Songdo, even if the record says Fairfax', () => {
  const rows = schedule({ ...input({ lastN: { n: 2, campus: 'Fairfax' } }), studentCampus: 'Fairfax' }, POLICIES.standard)
  const regular = rows.filter((m) => m.kind === 'study' && m.courses.length > 0)
  expect(regular.slice(-2).every((m) => m.campus === 'Fairfax')).toBe(true)
  expect(regular.slice(0, -2).every((m) => m.campus === 'Songdo')).toBe(true)
})
