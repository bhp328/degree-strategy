import { expect, test } from 'vitest'
import { resolveProgram } from '../ai/knowledge'
import { codePlans } from '../ai/pipelineV2'
import { computeStanding } from './engine'
import { buildProfile } from './profile'
import {
  SAMPLE_AUDIT,
  SAMPLE_DEFAULT_QUICK,
  SAMPLE_GOAL_EXTRA,
  SAMPLE_NAME,
  SAMPLE_TRANSCRIPT,
} from './sampleKorea'

const p = buildProfile({ transcriptText: SAMPLE_TRANSCRIPT, auditText: SAMPLE_AUDIT })

test('the sample is an anonymized Mason Korea CDS freshman with exact 15/16/0/3.73 standing and zero real PII', () => {
  expect(SAMPLE_NAME).toBe('Minjun Park')
  expect(resolveProgram(p.student)?.id).toBe('cds-bs')
  expect(p.student.campus).toBe('GMU Korea')
  expect(p.student.catalogYear).toBe('2025')
  expect(p.pii.names).toEqual(['Minjun Park'])
  expect(p.pii.gNumbers).toEqual(['G00000000'])
  expect(p.pii.advisors).toEqual(['Example Advisor'])
  expect(p.pii.emails).toEqual([])

  const st = computeStanding(p.attempts)
  expect(st.earnedCredits).toBe(15)
  expect(st.inProgressCredits).toBe(16)
  expect(st.upperLevelCredits).toBe(0)
  expect(st.gpa).toBe(3.73)
  expect(st.qualityPoints).toBe(56)
  expect(st.gpaHours).toBe(15)

  expect(p.attempts.filter((a) => a.status === 'completed').map((a) => a.code).sort()).toEqual([
    'CDS 101',
    'CDS 102',
    'COMM 101',
    'EVPP 108',
    'MATH 113',
    'RECR 145',
  ])
  expect(p.attempts.filter((a) => a.status === 'in_progress').map((a) => a.code).sort()).toEqual([
    'ACCT 203',
    'BUS 210',
    'CDS 130',
    'ENGH 101',
    'MATH 114',
  ])

  expect(SAMPLE_DEFAULT_QUICK).toEqual({
    next: 'military',
    awayStart: 'Fall 2027',
    awayTerms: 3,
    fairfax: 'lastTwo',
    load: null,
    aims: ['gpa'],
  })
  expect(SAMPLE_GOAL_EXTRA.ko).toContain('COS 301')
  expect(SAMPLE_GOAL_EXTRA.en).toContain('COS 301')
})

test('its plans start in Songdo, end with the two required Fairfax semesters, cover 120/45 credits, fill WI with CDS 302, and do not suggest EVPP 109', () => {
  const r = codePlans(p, SAMPLE_GOAL_EXTRA.ko, {
    lang: 'ko',
    preset: {
      leaveTerms: ['Fall 2027', 'Spring 2028', 'Fall 2028'],
      fairfaxTerms: [],
      lastN: { n: 2, campus: 'Fairfax' },
      military: { terms: 3, assumed: false, start: 'Fall 2027' },
    },
  })
  expect(r.nextTerm).toBe('Spring 2027')
  expect(r.validation.severe).toEqual([])
  for (const c of r.candidates) {
    const rows = c.strategy.semesters
    expect(rows[0]?.campus).toBe('Songdo')
    expect(rows.filter((m) => m.kind === 'study').slice(-2).map((m) => m.campus)).toEqual(['Fairfax', 'Fairfax'])
    expect(rows.reduce((n, m) => n + m.courses.reduce((k, x) => k + x.credits, 0), 0)).toBeGreaterThanOrEqual(89)
    expect(rows.flatMap((m) => m.courses).some((x) => /Writing Intensive/.test(x.why ?? ''))).toBe(false)
    const codes = rows.flatMap((m) => m.courses).map((x) => x.code)
    expect(codes).toContain('CDS 302')
    expect(codes).not.toContain('EVPP 109')
  }
})

test('saying "not going to Fairfax" keeps every term in Songdo', () => {
  const r = codePlans(p, '', { lang: 'ko', preset: { leaveTerms: [], fairfaxTerms: [], noFairfax: true } })
  for (const c of r.candidates) expect(c.strategy.semesters.every((m) => m.campus !== 'Fairfax')).toBe(true)
})
