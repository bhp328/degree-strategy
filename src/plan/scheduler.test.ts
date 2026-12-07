import { describe, expect, test } from 'vitest'
import { emptyConstraints, type GoalConstraints } from '../ai/constraints.ts'
import { knownProgramCodes, prereqMapFor, resolveProgram } from '../ai/knowledge.ts'
import { syntheticProfile } from '../ai/testkit.ts'
import { validateStrategies } from '../ai/validate.ts'
import { mergeConstraints } from '../ai/constraints.ts'
import type { AcademicProfile, RequirementBlock, StillNeededOption } from '../lib/types.ts'
import { auditCredits, candidates, metricsOf, requirementSlots, schedule, skippedAlternatives, POLICIES, type ScheduleInput } from './scheduler.ts'
import { coreCourse } from './masonCore.ts'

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

const opt = (o: Partial<StillNeededOption>): StillNeededOption => ({ mode: 'atLeast', quantity: 3, unit: 'credits', codes: [], patterns: [], attributes: [], text: '', ...o }) as StillNeededOption
const blk = (title: string, o: Partial<RequirementBlock> = {}): RequirementBlock => {
  const b = { id: title, title, kind: 'section', status: 'incomplete', courses: [], rules: [], stillNeeded: { options: [] }, notCounted: [], rawLines: [], children: [], ...o } as RequirementBlock
  if (!o.rules) b.rules = b.stillNeeded.options
  return b
}
const withBlocks = (requirements: RequirementBlock[]): AcademicProfile => ({ ...profile, requirements })

describe('real-audit shapes (a CDS student with a registered next term)', () => {
  const lit = blk('Literature', { remaining: 1, stillNeeded: { options: [opt({ attributes: ['Literature [ULIT]'] })] } as RequirementBlock['stillNeeded'] })
  const wi = blk('Writing Intensive', { remaining: 1, stillNeeded: { options: [opt({ quantity: 1, unit: 'courses', codes: ['CDS 302'], attributes: ['Writing Intensive in Major [UWIM]'] })] } as RequirementBlock['stillNeeded'] })
  const wiMajor = blk('Writing Intensive in major', { remaining: 1, stillNeeded: { options: [opt({ quantity: 1, unit: 'courses', attributes: ['Writing Intensive in Major [UWIM]'] })] } as RequirementBlock['stillNeeded'] })
  const sci = blk('Science or Engineering', { remaining: 1, creditsApplied: 3, courses: [{ code: 'EVPP 108', term: "Spring '26", grade: 'A', credits: 3, state: 'taken' }], stillNeeded: { options: [opt({ quantity: 6, attributes: ['Natural Science Overview [UNSO]'] })] } as RequirementBlock['stillNeeded'] })
  const it = blk('Information Technology and Computing Course', { status: 'in_progress', stillNeeded: { options: [opt({ quantity: 1, unit: 'courses', attributes: ['Info Tech (complete) [UITC]'] })] } as RequirementBlock['stillNeeded'] })
  const core = blk('Core Required Courses', { remaining: 2, rawLines: ['CDS 151 | Data Ethics in an Information Society | 1 CREDITS'], stillNeeded: { options: [opt({ quantity: 1, unit: 'courses', codes: ['CDS 151'] }), opt({ quantity: 1, unit: 'courses', codes: ['CDS 302'] })] } as RequirementBlock['stillNeeded'] })
  const p = withBlocks([blk('Mason Core', { children: [lit, wi, wiMajor, sci, it] }), core])
  const slots = (registered: string[]) => requirementSlots({ profile: p, prereqs: {}, lang: 'ko', constraints: { ...emptyConstraints(), registered } }).filter((s) => s.kind !== 'upper' && s.kind !== 'free')

  test('a registered course fills its requirement: by code, by audit-stated attribute, by catalog attribute', () => {
    const none = slots([]).map((s) => s.satisfies[0])
    expect(none).toEqual(expect.arrayContaining(['Literature', 'Writing Intensive', 'Core Required Courses']))
    const got = slots(['ENGH 201', 'CDS 302', 'CDS 151']).map((s) => s.satisfies[0])
    expect(got).not.toContain('Literature')
    expect(got).not.toContain('Writing Intensive')
    expect(got).not.toContain('Writing Intensive in major')
    expect(got).not.toContain('Core Required Courses')
  })
  test('credits the audit applied count even when only an attribute ties them; in-progress blocks need nothing', () => {
    const s = slots([])
    expect(s.filter((x) => x.satisfies[0] === 'Science or Engineering')).toHaveLength(1)
    expect(s.some((x) => x.satisfies[0] === 'Information Technology and Computing Course')).toBe(false)
  })
  test('a course the audit lists with its credits keeps them (CDS 151 is 1 credit)', () => {
    expect(auditCredits(p, 'CDS 151')).toBe(1)
    expect(auditCredits(p, 'XYZ 999')).toBe(3)
  })
  test('choose-one branches: only the cheaper branch named after the parent; unrelated nested sections stay', () => {
    const withC = blk('Extended Core Courses with CDS 101 & 102', { remaining: 7 })
    const without = blk('Extended Core Courses without CDS 101 & 102', { remaining: 8 })
    const multi = blk('Extended Multidisciplinary Core Courses', { remaining: 4 })
    const gc = blk('Global Context Course', { remaining: 1 })
    const gateway = blk('Global Gateway Global Contexts', { remaining: 2 })
    const transfer = blk('Global Understanding Course - Transfer Only', { remaining: 1 })
    const litNested = blk('Literature', { remaining: 1 })
    const skip = skippedAlternatives([blk('Extended Core Courses', { remaining: 7, children: [withC, without, multi] }), blk('Global Contexts', { remaining: 1, children: [gc, gateway, transfer, litNested] })])
    expect(skip.has(without)).toBe(true)
    expect(skip.has(withC)).toBe(false)
    expect(skip.has(multi)).toBe(false)
    expect(skip.has(gateway)).toBe(true)
    expect(skip.has(transfer)).toBe(true)
    expect(skip.has(gc)).toBe(false)
    expect(skip.has(litNested)).toBe(false)
  })
  test('registered courses are the first study term and survive the merge with the model constraints', () => {
    const merged = mergeConstraints({ ...emptyConstraints(), registered: ['CDS 302', 'ENGH 201'] }, emptyConstraints())
    expect(merged.registered).toEqual(['CDS 302', 'ENGH 201'])
    const rows = schedule({ ...input(merged), startTerm: 'Spring 2027' }, POLICIES.standard)
    expect(rows[0]?.courses.slice(0, 2).map((c) => c.code)).toEqual(['CDS 302', 'ENGH 201'])
  })

  test('auditor B4/B5 regressions: P-graded course counts as passed and low grade triggers retake before dependent', () => {
    const pPass: AcademicProfile = {
      ...profile,
      attempts: [...profile.attempts.filter((a) => a.code !== 'ECON 103'), { code: 'ECON 103', title: 'Micro', credits: 3, grade: 'P', term: 'Fall 2025', status: 'completed' }],
    }
    const slotsPass = requirementSlots({ ...input(), profile: pPass, prereqs: { 'ECON 330': { code: 'ECON 103', minGrade: 'C' } } })
    expect(slotsPass.some((s) => s.code === 'ECON 103')).toBe(false)

    const pLow: AcademicProfile = {
      ...profile,
      attempts: [...profile.attempts.filter((a) => a.code !== 'ECON 103'), { code: 'ECON 103', title: 'Micro', credits: 3, grade: 'D', term: 'Fall 2025', status: 'completed' }],
    }
    const slotsLow = requirementSlots({ ...input(), profile: pLow, prereqs: { 'ECON 330': { code: 'ECON 103', minGrade: 'C' } } })
    expect(slotsLow.some((s) => s.code === 'ECON 103')).toBe(true)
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

  test('named Fairfax terms win over "last two" when the plan reaches them; otherwise the last two go', () => {
    const plain = schedule(input(), POLICIES.light).filter((m) => m.kind === 'study')
    const named = [plain[1]?.term, plain[2]?.term] as string[]
    const rows = schedule(input({ lastN: { n: 2, campus: 'Fairfax' }, fairfaxTerms: named }), POLICIES.light)
    expect(rows.filter((m) => m.campus === 'Fairfax').map((m) => m.term)).toEqual(named)
    const beyond = schedule(input({ lastN: { n: 2, campus: 'Fairfax' }, fairfaxTerms: ['Fall 2040'] }), POLICIES.standard).filter((m) => m.kind === 'study')
    expect(beyond.slice(-2).map((m) => m.campus)).toEqual(['Fairfax', 'Fairfax'])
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

describe('requirement-named open slots & balanced interleaving', () => {
  test('Mason Core slots get real catalog courses with alternatives; Apex is never made up', () => {
    const apex = blk('Mason Apex', { remaining: 1, stillNeeded: { options: [opt({ attributes: ['Mason Apex [UAPX]'] })] } as RequirementBlock['stillNeeded'] })
    const arts = blk('Arts', { remaining: 1, stillNeeded: { options: [opt({ attributes: ['Arts [UFA]'] })] } as RequirementBlock['stillNeeded'] })
    const gc = blk('Global Context Course', { remaining: 1, stillNeeded: { options: [opt({ attributes: ['Global Contexts [UGCX]'] })] } as RequirementBlock['stillNeeded'] })
    const sci = blk('Science or Engineering', { remaining: 1, stillNeeded: { options: [opt({ attributes: ['Natural Science Overview [UNSO]'] })] } as RequirementBlock['stillNeeded'] })
    const p = withBlocks([blk('Mason Core', { children: [arts, gc, apex] }), sci])
    const slots = requirementSlots({ profile: p, prereqs: {}, lang: 'ko' })
    // Mason Core slots get a real course from the official catalog list, never a made-up code
    const core = slots.filter((s) => s.kind === 'open' && s.satisfies[0] !== 'Mason Apex')
    for (const s of core) {
      expect(coreCourse(s.code), s.code).toBeDefined()
      expect(s.alts?.length ?? 0).toBeGreaterThanOrEqual(1)
    }
    // one course for Arts + Global Contexts (catalog: up to two such courses), named in the note
    const both = core.find((s) => s.satisfies.includes('Arts'))
    expect(both?.satisfies).toEqual(['Arts', 'Global Context Course'])
    expect(coreCourse(both?.code ?? '')?.cats).toEqual(expect.arrayContaining(['UFA', 'UGCX']))
    expect(both?.note).toContain('Arts + Global Context Course')
    const sciSlot = core.find((s) => s.satisfies[0] === 'Science or Engineering')
    expect(coreCourse(sciSlot?.code ?? '')?.cats).toContain('UNSO')
    // Apex needs a course of the student's own program: without program knowledge it stays open with its note
    const apexSlot = slots.find((s) => s.satisfies[0] === 'Mason Apex')
    expect(apexSlot?.code).toMatch(/^FREE 3\d{2}$/)
    expect(apexSlot?.note).toBe('Mason Apex · 3학점 (승인 과목 확인 필요)')
    expect(slots.some((s) => s.code === 'CDS 492')).toBe(false)
  })
})
