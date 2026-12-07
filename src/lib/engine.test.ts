import { describe, expect, it } from 'vitest'
import {
  compareTerms,
  computeGpa,
  computeStanding,
  creditSummary,
  formatTerm,
  isUpperLevel,
  nextTerms,
  parseTerm,
  projectGpa,
  requiredAverageGpa,
  resolveRepeats,
  validatePlan,
  verifyAgainstTranscript,
  type Plan,
  type PrereqMap,
} from './engine.ts'
import { TRANSCRIPT_TEXT } from './fixtures.ts'
import { gradePoints, meetsMinGrade } from './grades.ts'
import { buildProfile } from './profile.ts'
import type { CourseAttempt } from './types.ts'

const profile = buildProfile({ transcriptText: TRANSCRIPT_TEXT })
const att = (code: string, grade: string | null, term: string, extra: Partial<CourseAttempt> = {}): CourseAttempt => ({
  code,
  title: '',
  term,
  credits: 3,
  grade,
  status: grade === null ? 'in_progress' : 'completed',
  ...extra,
})

describe('grades and terms', () => {
  it('GMU grade scale', () => {
    expect([gradePoints('A+'), gradePoints('A-'), gradePoints('B+'), gradePoints('C-'), gradePoints('D'), gradePoints('F')]).toEqual([4, 3.67, 3.33, 1.67, 1, 0])
    expect(gradePoints('W')).toBeUndefined()
    expect(meetsMinGrade('C', 'C')).toBe(true)
    expect(meetsMinGrade('C-', 'C')).toBe(false)
  })
  it('term parsing and arithmetic', () => {
    expect(parseTerm("FALL '26")).toEqual({ season: 'Fall', year: 2026 })
    expect(parseTerm('Spring 2027')).toEqual({ season: 'Spring', year: 2027 })
    expect(parseTerm('nonsense')).toBeNull()
    expect(compareTerms('Spring 2026', 'Summer 2026')).toBeLessThan(0)
    expect(compareTerms('Fall 2026', 'Spring 2027')).toBeLessThan(0)
    expect(nextTerms('Spring 2026', 4).map(formatTerm)).toEqual(['Summer 2026', 'Fall 2026', 'Spring 2027', 'Summer 2027'])
    expect(nextTerms('Fall 2026', 3, { includeSummer: false }).map(formatTerm)).toEqual(['Spring 2027', 'Fall 2027', 'Spring 2028'])
    expect(nextTerms('Fall 2026', 0)).toEqual([])
  })
  it('upper level means 300+', () => {
    expect(isUpperLevel('ECON 306')).toBe(true)
    expect(isUpperLevel('ECON 299')).toBe(false)
  })
})

describe('GPA, repeats, credits (synthetic transcript)', () => {
  it('matches the printed transcript GPA, hours and quality points', () => {
    const v = verifyAgainstTranscript(profile)
    expect(v.computedGpa).toBe(3.29)
    expect(v.reportedGpa).toBe(3.29)
    expect(v.gpaMatches).toBe(true)
    expect(v.computedGpaHours).toBe(21)
    expect(v.computedQualityPoints).toBe(69)
    expect(v.computedEarnedInstitution).toBe(21)
    expect(v.rowQualityMismatches).toBe(0)
    expect(v.consistent).toBe(true)
  })
  it('detects a wrong printed quality-point row', () => {
    const bad = structuredClone(profile)
    const a = bad.attempts.find((x) => x.code === 'ENGH 101')
    if (a) a.qualityPoints = 12
    expect(verifyAgainstTranscript(bad).rowQualityMismatches).toBe(1)
  })
  it('W and in-progress are excluded from GPA; F counts only until repeated', () => {
    const { counted, superseded } = resolveRepeats(profile.attempts)
    expect(counted.some((a) => a.grade === 'W')).toBe(false)
    expect(superseded.map((a) => [a.code, a.grade])).toEqual([['STAT 250', 'F']])
  })
  it('standing: earned, transfer, test, upper-level, in-progress', () => {
    const s = computeStanding(profile.attempts)
    expect(s).toMatchObject({
      institutionCredits: 21,
      transferCredits: 6,
      testCredits: 3,
      earnedCredits: 30,
      upperLevelCredits: 6,
      inProgressCredits: 12,
      lastCompletedTerm: 'Spring 2025',
    })
  })
  it('without repeat flags the most recent attempt counts', () => {
    const attempts = [att('X 101', 'F', 'Fall 2024'), att('X 101', 'B', 'Spring 2025'), att('Y 101', 'A', 'Fall 2024')]
    expect(computeGpa(attempts)).toEqual({ gpa: 3.5, gpaHours: 6, qualityPoints: 21 })
    expect(computeStanding(attempts).earnedCredits).toBe(6)
    // a later worse grade replaces an earlier better one (undergraduate repeat rule)
    expect(computeGpa([att('X 101', 'B', 'Fall 2024'), att('X 101', 'C', 'Spring 2025')]).gpa).toBe(2)
  })
  it('flags win over order, and unflagged duplicates remain when flags exist (repeatable courses)', () => {
    const flagged = [
      att('X 101', 'A', 'Fall 2024', { repeatFlag: 'E' }),
      att('X 101', 'C', 'Spring 2025', { repeatFlag: 'I' }),
      att('TOPIC 390', 'A', 'Fall 2024'),
      att('TOPIC 390', 'B', 'Spring 2025'),
    ]
    expect(computeGpa(flagged)).toEqual({ gpa: 3, gpaHours: 9, qualityPoints: 27 })
  })
  it('empty and all-W input gives null GPA', () => {
    expect(computeGpa([]).gpa).toBeNull()
    expect(computeGpa([att('X 101', 'W', 'Fall 2024')]).gpa).toBeNull()
  })
  it('credit summary toward 120 and 45 upper-level', () => {
    expect(creditSummary(profile.attempts)).toEqual({ earned: 30, inProgress: 12, upperEarned: 6, creditsRemaining: 78, upperRemaining: 30 })
  })
})

describe('projected GPA', () => {
  it('uses hypothetical grades for in-progress courses and new courses', () => {
    const p = projectGpa(profile.attempts, [
      { code: 'ECON 321', grade: 'A' },
      { code: 'STAT 350', grade: 'B' },
      { code: 'ECON 490', grade: 'A-' },
      { code: 'MATH 213', grade: 'C' },
      { code: 'NEW 301', grade: 'A', credits: 3 },
    ])
    // 69 + 12 + 9 + 11.01 + 6 + 12 = 119.01 over 36 hours
    expect(p.current).toBe(3.29)
    expect(p.projected).toBe(3.31)
    expect(p.delta).toBe(0.02)
    expect(p.projectedGpaHours).toBe(36)
  })
  it('a hypothetical retake replaces a failing grade', () => {
    const attempts = [att('X 101', 'F', 'Fall 2024'), att('Y 101', 'A', 'Fall 2024'), att('X 101', null, 'Spring 2025')]
    const p = projectGpa(attempts, [{ code: 'X 101', grade: 'B' }])
    expect(p.current).toBe(2)
    expect(p.projected).toBe(3.5)
  })
  it('required average for a target GPA', () => {
    const cur = computeGpa(profile.attempts)
    expect(requiredAverageGpa(cur, 15, 3.5)).toBe(3.8)
    expect(requiredAverageGpa(cur, 0, 3.5)).toBeNull()
  })
})

describe('validatePlan', () => {
  const prereqs: PrereqMap = {
    'ECON 400': { all: ['ECON 306', { code: 'ECON 311', minGrade: 'C' }] },
    'ECON 410': { any: ['ECON 400', 'ECON 499'] },
    'ECON 420': 'ECON 321',
    'ECON 430': { code: 'ECON 306', coreq: true },
    'ECON 440': { code: 'ECON 311', minGrade: 'A' },
  }
  const mk = (term: string, ...courses: [string, number?][]) => ({ term, courses: courses.map(([code, credits]) => ({ code, credits: credits ?? 3 })) })

  it('flags already-passed, in-progress and repeated-in-plan courses', () => {
    const plan: Plan = [mk('Spring 2026', ['ECON 104'], ['ECON 321'], ['ECON 330']), mk('Fall 2026', ['ECON 330'])]
    const v = validatePlan(profile, plan)
    const kinds = v.issues.map((i) => `${i.kind}:${i.code ?? ''}`)
    expect(kinds).toContain('duplicate_passed:ECON 104')
    expect(kinds).toContain('duplicate_in_progress:ECON 321')
    expect(kinds).toContain('duplicate_in_plan:ECON 330')
    // duplicates add no credits: 3 (ECON 330) once
    expect(v.plannedCredits).toBe(3)
  })
  it('graduation is the last planned term even when 120/45 is reached earlier (required courses still left)', () => {
    const many = Array.from({ length: 30 }, (_, i) => [`ZZZ ${300 + i}`, 4] as [string, number])
    const v = validatePlan(profile, [mk('Fall 2026', ...many.slice(0, 15)), mk('Spring 2027', ...many.slice(15)), mk('Fall 2027', ['ECON 499'])])
    expect(v.projectedGraduationTerm).toBe('Fall 2027')
  })
  it('a failed or low-grade course is a retake warning, not an error', () => {
    const p = buildProfile({ transcriptText: TRANSCRIPT_TEXT })
    const psyc = p.attempts.find((a) => a.code === 'PSYC 100')
    if (psyc) psyc.grade = 'D'
    const v = validatePlan(p, [mk('Spring 2026', ['PSYC 100'])])
    expect(v.issues.find((i) => i.code === 'PSYC 100')).toMatchObject({ kind: 'retake', severity: 'warning' })
  })
  it('credit load limits (fall/spring 18, summer 12)', () => {
    const v = validatePlan(profile, [
      mk('Spring 2026', ['A 301'], ['A 302'], ['A 303'], ['A 304'], ['A 305'], ['A 306'], ['A 307']),
      mk('Summer 2026', ['B 301'], ['B 302'], ['B 303'], ['B 304'], ['B 305']),
      mk('Fall 2026', ['C 301'], ['C 302'], ['C 303'], ['C 304'], ['C 305'], ['C 306']),
    ])
    const over = v.issues.filter((i) => i.kind === 'overload').map((i) => i.term)
    expect(over).toEqual(['Spring 2026', 'Summer 2026'])
    expect(validatePlan(profile, [mk('Summer 2026', ['B 301'], ['B 302'], ['B 303'], ['B 304'])], { maxSummer: 14 }).issues.filter((i) => i.kind === 'overload')).toEqual([])
  })
  it('prerequisites with all/any/minGrade/coreq, using in-progress and earlier-planned courses', () => {
    const v = validatePlan(
      profile,
      [
        mk('Spring 2026', ['ECON 400'], ['ECON 420'], ['ECON 430'], ['ECON 440']),
        mk('Fall 2026', ['ECON 410']),
        mk('Spring 2027', ['ECON 499']),
      ],
      { prereqs },
    )
    const errs = v.issues.filter((i) => i.kind === 'prereq').map((i) => i.code)
    expect(errs).toEqual(['ECON 440']) // needs A in ECON 311, has A-
    expect(v.issues.some((i) => i.kind === 'prereq_assumes_in_progress' && i.code === 'ECON 420')).toBe(true)
    expect(v.prereqUnchecked).toEqual(['ECON 499'])
  })
  it('missing prereq in plan is an error naming what is unmet; later term satisfies', () => {
    const p = validatePlan(profile, [mk('Spring 2026', ['ECON 410']), mk('Fall 2026', ['ECON 400'])], { prereqs })
    expect(p.issues.find((i) => i.kind === 'prereq')).toMatchObject({ code: 'ECON 410', term: 'Spring 2026' })
    expect(p.issues.find((i) => i.kind === 'prereq')?.message).toContain('one of')
  })
  it('term problems: unrecognised, duplicated, out of order, not in the future', () => {
    const v = validatePlan(profile, [mk('Fall 2026', ['A 301']), mk('Spring 2026', ['A 302']), mk('Spring 2026', ['A 303']), mk('Someday', ['A 304']), mk('Fall 2025', ['A 305'])])
    const kinds = v.issues.map((i) => i.kind)
    expect(kinds).toContain('term_unrecognized')
    expect(kinds).toContain('term_order')
    expect(kinds).toContain('term_not_future')
    expect(v.terms.map((t) => t.term)).toEqual(['Fall 2025', 'Spring 2026', 'Spring 2026', 'Fall 2026'])
  })
  it('projects the graduation term from credits (120) and upper-level (45)', () => {
    const terms = nextTerms('Fall 2025', 6, { includeSummer: false }).map(formatTerm)
    const plan: Plan = terms.map((t, ti) => mk(t, ...[0, 1, 2, 3, 4].map((i): [string] => [`ELEC ${300 + ti * 5 + i}`])))
    const five = validatePlan(profile, plan.slice(0, 5))
    expect(five.projectedTotalCredits).toBe(117) // 30 + 12 in progress + 75 planned
    expect(five.creditsShortfall).toBe(3)
    expect(five.projectedGraduationTerm).toBeNull()
    const six = validatePlan(profile, plan)
    expect(six.projectedGraduationTerm).toBe('Fall 2028')
    expect(six.terms.at(-1)).toMatchObject({ cumulativeCredits: 132 })
    expect(six.upperShortfall).toBe(0)
  })
  it('upper-level shortfall delays graduation even when 120 credits are reached', () => {
    const terms = nextTerms('Fall 2025', 6, { includeSummer: false }).map(formatTerm)
    const plan: Plan = terms.map((t, ti) => mk(t, ...[0, 1, 2, 3, 4].map((i): [string] => [`LOW ${100 + ti * 5 + i}`])))
    const v = validatePlan(profile, plan)
    expect(v.projectedTotalCredits).toBe(132)
    expect(v.upperShortfall).toBe(30)
    expect(v.projectedGraduationTerm).toBeNull()
  })
  it('rejects bad credit values and empty plans cleanly', () => {
    expect(validatePlan(profile, [mk('Spring 2026', ['A 301', -3])]).issues[0]?.kind).toBe('bad_credits')
    const v = validatePlan({ attempts: [] }, [])
    expect(v).toMatchObject({ plannedCredits: 0, projectedGraduationTerm: null, creditsShortfall: 120 })
  })
})

it('counts two Game Design capstones without treating the second as a retake', () => {
  const first = att('GAME 490', 'A', 'Fall 2027')
  const second = att('GAME 490', 'B', 'Spring 2028')
  expect(computeStanding([first, second]).earnedCredits).toBe(6)
  const checked = validatePlan({ attempts: [first] }, [
    { term: 'Spring 2028', courses: [{ code: 'GAME 490', credits: 3 }] },
    { term: 'Fall 2028', courses: [{ code: 'GAME 490', credits: 3 }] },
    { term: 'Spring 2029', courses: [{ code: 'GAME 490', credits: 3 }] },
  ])
  expect(checked.plannedCredits).toBe(6)
  expect(checked.issues.map((issue) => issue.kind)).toEqual(['repeat_credit_limit'])
})
