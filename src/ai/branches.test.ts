import { expect, test } from 'vitest'
import { buildProfile } from '../lib/profile'
import { SAMPLE_AUDIT, SAMPLE_GOAL_EXTRA, SAMPLE_TRANSCRIPT } from '../lib/sampleKorea'
import { gradeBranches } from './branches'

const p = buildProfile({ transcriptText: SAMPLE_TRANSCRIPT, auditText: SAMPLE_AUDIT })
const opts = { lang: 'ko' as const, preset: { leaveTerms: ['Fall 2027', 'Spring 2028', 'Fall 2028'], fairfaxTerms: [], lastN: { n: 2, campus: 'Fairfax' as const } } }

test('grade branches: MATH 114 gates the registered MATH 203 (C); lower grades mean a retake, F costs a term', () => {
  const [b] = gradeBranches(p, SAMPLE_GOAL_EXTRA.ko, opts, '표준 속도')
  expect(b?.code).toBe('MATH 114')
  expect(b?.minGrade).toBe('C')
  expect(b?.gates[0]).toBe('MATH 203')
  const row = (g: string) => b?.rows.find((r) => r.grade === g)
  expect(row('C')?.band).toBe('ok')
  expect(row('C')?.later).toBe(0)
  expect(row('C-')?.band).toBe('below')
  expect(row('C-')?.action).toContain('MATH 114 재수강')
  expect(row('C-')?.action).toContain('MATH 203 취소')
  expect(row('F')?.band).toBe('fail')
  expect(row('F')?.later).toBeGreaterThanOrEqual(row('C-')?.later ?? 0)
  // GPA falls with the grade; computed from the record (15 GPA hours, 56 quality points) + other courses at 3.73
  const gpas = b?.rows.map((r) => r.gpa) ?? []
  expect([...gpas].sort((x, y) => y - x)).toEqual(gpas)
  expect(row('A')?.gpa).toBeCloseTo((56 + 3.73 * 12 + 4 * 4) / (15 + 12 + 4), 2)
})
