import { describe, expect, test } from 'vitest'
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

describe('leftover credits are not pushed to the end (tuition bands: Songdo 16, Fairfax 15)', () => {
  const cr = (m: { courses: { credits: number }[] }) => m.courses.reduce((n, x) => n + x.credits, 0)
  const cases: { name: string; goal: string; preset: Parameters<typeof codePlans>[2] }[] = [
    { name: 'sample: military Fall 2027 x3, last two at Fairfax, registered', goal: SAMPLE_GOAL_EXTRA.ko, preset: { lang: 'ko', preset: { leaveTerms: ['Fall 2027', 'Spring 2028', 'Fall 2028'], fairfaxTerms: [], lastN: { n: 2, campus: 'Fairfax' }, military: { terms: 3, assumed: false, start: 'Fall 2027' } } } },
    { name: 'sample without registration', goal: '', preset: { lang: 'ko', preset: { leaveTerms: ['Fall 2027', 'Spring 2028', 'Fall 2028'], fairfaxTerms: [], lastN: { n: 2, campus: 'Fairfax' } } } },
    { name: 'no leave, last two at Fairfax', goal: '', preset: { lang: 'ko', preset: { leaveTerms: [], fairfaxTerms: [], lastN: { n: 2, campus: 'Fairfax' } } } },
    { name: 'two leave terms, last two at Fairfax', goal: SAMPLE_GOAL_EXTRA.ko, preset: { lang: 'ko', preset: { leaveTerms: ['Fall 2027', 'Spring 2028'], fairfaxTerms: [], lastN: { n: 2, campus: 'Fairfax' } } } },
    { name: 'all Songdo', goal: '', preset: { lang: 'ko', preset: { leaveTerms: [], fairfaxTerms: [], noFairfax: true } } },
  ]
  for (const k of cases) {
    test(k.name, () => {
      const r = codePlans(p, k.goal, k.preset)
      for (const c of r.candidates) {
        const rows = c.strategy.semesters
        const study = rows.filter((m) => m.courses.length > 0)
        const over = rows.filter((m) => m.kind === 'study' && cr(m) > (m.campus === 'Fairfax' ? 15 : 16))
        const last = study.at(-1)
        const shortTail = !!last && last.kind === 'study' && cr(last) <= 8
        // the fast plan (18 cr + summers) cannot fit the bands; every other plan must
        if (c.policy !== 'fast') {
          expect(over.map((m) => `${c.policy} ${m.term} ${cr(m)}`)).toEqual([])
          expect(shortTail ? `${c.policy} ${last?.term} ${cr(last ?? { courses: [] })}` : '').toBe('')
        }
        // whenever extra tuition or a short last term is left, the plan says why in one line
        if (over.length > 0 || shortTail) expect(c.strategy.risks[0]?.text).toMatch(/학비 기준|마지막 학기/)
        // limits still hold: Fairfax 2 regular terms, summer at most 12
        expect(rows.filter((m) => m.kind === 'study' && m.campus === 'Fairfax').length).toBeLessThanOrEqual(2)
        for (const m of rows.filter((x) => x.kind === 'summer')) expect(cr(m)).toBeLessThanOrEqual(12)
      }
      expect(r.validation.severe).toEqual([])
    })
  }

  test('the sample standard plan: same graduation term, no extra tuition (was Spring 2031 with Fairfax 18 cr)', () => {
    const r = codePlans(p, SAMPLE_GOAL_EXTRA.ko, cases[0]?.preset)
    const std = r.candidates.find((c) => c.policy === 'standard')
    expect(std?.metrics.graduationTerm).toBe('Spring 2031')
    expect(std?.strategy.semesters.filter((m) => m.campus === 'Fairfax').map(cr)).toEqual([15, 15])
    // the registered courses stay in Spring 2027; a 100-level elective (not a 300-level one) fills it to 16
    const first = std?.strategy.semesters[0]
    expect(first && cr(first)).toBe(16)
    expect(first?.courses.filter((x) => x.source === 'code-fill').every((x) => /\b1\d\d\b/.test(x.code))).toBe(true)
  })

  test('a stated 12-credit load is kept: the short last term stays and says why', () => {
    const r = codePlans(p, '', { lang: 'ko', preset: { leaveTerms: [], fairfaxTerms: [], noFairfax: true, perTermCredits: 12 } })
    for (const c of r.candidates) {
      const rows = c.strategy.semesters
      for (const m of rows) if (m.kind === 'study') expect(cr(m)).toBeLessThanOrEqual(12)
      const last = rows.filter((m) => m.courses.length > 0).at(-1)
      if (last && last.kind === 'study' && cr(last) <= 8) expect(c.strategy.risks[0]?.text).toMatch(/학기당 12학점 조건이라 마지막 학기/)
    }
    expect(r.candidates.some((c) => /학기당 12학점 조건이라 마지막 학기/.test(c.strategy.risks[0]?.text ?? ''))).toBe(true)
  })
})
