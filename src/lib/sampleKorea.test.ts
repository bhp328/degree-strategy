import { expect, test } from 'vitest'
import { buildProfile } from './profile'
import { SAMPLE_AUDIT, SAMPLE_TRANSCRIPT } from './sampleKorea'
import { resolveProgram } from '../ai/knowledge'
import { computeStanding } from './engine'
import { codePlans } from '../ai/pipelineV2'

const p = buildProfile({ transcriptText: SAMPLE_TRANSCRIPT, auditText: SAMPLE_AUDIT })

test('the sample is a Mason Korea CDS sophomore the planner fully supports', () => {
  expect(resolveProgram(p.student)?.id).toBe('cds-bs')
  expect(p.student.campus).toBe('GMU Korea')
  const st = computeStanding(p.attempts)
  expect(st.gpa).toBeCloseTo(3.31, 2)
  expect(p.attempts.filter((a) => a.status === 'in_progress').map((a) => a.code).sort()).toEqual(['CDS 151', 'CDS 230', 'ENGH 201', 'MATH 203', 'STAT 250'])
})

test('its plans start in Songdo, end with the two required Fairfax semesters, cover 120 credits, and fill Writing Intensive with CDS 302', () => {
  const r = codePlans(p, '', { lang: 'ko' })
  expect(r.nextTerm).toBe('Spring 2027')
  expect(r.validation.severe).toEqual([])
  for (const c of r.candidates) {
    const rows = c.strategy.semesters
    expect(rows[0]?.campus).toBe('Songdo')
    expect(rows.filter((m) => m.kind === 'study').slice(-2).map((m) => m.campus)).toEqual(['Fairfax', 'Fairfax'])
    expect(rows.reduce((n, m) => n + m.courses.reduce((k, x) => k + x.credits, 0), 0)).toBeGreaterThanOrEqual(77)
    expect(rows.flatMap((m) => m.courses).some((x) => /Writing Intensive/.test(x.why ?? ''))).toBe(false)
    expect(rows.flatMap((m) => m.courses).map((x) => x.code)).toContain('CDS 302')
  }
})

test('saying "not going to Fairfax" keeps every term in Songdo', () => {
  const r = codePlans(p, '', { lang: 'ko', preset: { leaveTerms: [], fairfaxTerms: [], noFairfax: true } })
  for (const c of r.candidates) expect(c.strategy.semesters.every((m) => m.campus !== 'Fairfax')).toBe(true)
})
