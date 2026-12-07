import { describe, expect, test } from 'vitest'
import { getPolicy, prereqMapFor, selectPolicyIds } from '../ai/knowledge.ts'
import type { Strategy, StrategyCourse, StrategySemester } from '../ai/schema.ts'
import { makeT } from '../app/i18n.ts'
import type { PrereqMap } from '../lib/engine.ts'
import { emptyProfile, type AcademicProfile } from '../lib/types.ts'
import { backupPlanFor, costSignalsOf } from './costAndBackup.ts'

const course = (code: string, credits = 3, satisfies: string[] = [], source?: 'code-fill'): StrategyCourse => ({
  code,
  credits,
  why: '',
  satisfies,
  ...(source ? { source } : {}),
})

const sem = (
  term: string,
  campus: StrategySemester['campus'],
  kind: StrategySemester['kind'],
  courses: StrategyCourse[],
): StrategySemester => ({ term, campus, kind, courses })

const makeStrategy = (semesters: StrategySemester[]): Strategy => ({
  id: 'standard',
  name: '표준 속도',
  thesis: '',
  semesters,
  pros: [],
  cons: [],
  risks: [],
  graduationTermClaim: '',
})

describe('costSignalsOf', () => {
  test('clean 15cr plan with 2 regular Fairfax terms and a light final term has no cost flags', () => {
    const semesters = [
      sem('Spring 2027', 'Songdo', 'study', [course('CDS 230'), course('MATH 114', 4), course('ENGH 201'), course('STAT 250'), course('CDS 151', 1)]), // 14cr
      sem('Fall 2027', 'Songdo', 'leave', []),
      sem('Spring 2028', 'Fairfax', 'study', [course('CDS 302'), course('CDS 303'), course('CDS 411'), course('FREE 301'), course('FREE 302')]), // 15cr
      sem('Fall 2028', 'Fairfax', 'study', [course('CDS 403'), course('CDS 492'), course('FREE 303')]), // 9cr final term -> NOT part-time flagged
    ]
    const ko = costSignalsOf(semesters, 'ko')
    expect(ko.overloadTerms).toEqual([])
    expect(ko.summerTerms).toEqual([])
    expect(ko.fairfaxRegularCount).toBe(2)
    expect(ko.fairfaxExtraCost).toBe(false)
    expect(ko.partTimeTerms).toEqual([])
    expect(ko.tags).toEqual([])
    expect(ko.hasFlags).toBe(false)
  })

  test('flags overload (>16cr), summer billing, 3rd+ Fairfax tuition cliff, and non-final part-time (<12cr) in KO and EN', () => {
    const semesters = [
      sem('Spring 2027', 'Songdo', 'study', [course('CDS 130'), course('MATH 113', 4), course('ENGH 101'), course('STAT 250'), course('CDS 230'), course('CDS 151', 2)]), // 18cr overload
      sem('Summer 2027', 'Songdo', 'summer', [course('ENGH 201'), course('FREE 101')]), // 6cr summer
      sem('Fall 2027', 'Songdo', 'study', [course('CDS 301'), course('CDS 302'), course('FREE 102')]), // 9cr non-final part-time
      sem('Summer 2028', 'Fairfax', 'summer', []), // empty summer should NOT be flagged or counted as regular Fairfax
      sem('Fall 2028', 'Fairfax', 'study', [course('CDS 303'), course('CDS 411'), course('FREE 301'), course('FREE 302'), course('FREE 303'), course('CDS 151', 2)]), // 17cr overload + Fairfax #1
      sem('Spring 2029', 'Fairfax', 'study', [course('CDS 403'), course('FREE 304'), course('FREE 305'), course('FREE 306')]), // 12cr + Fairfax #2
      sem('Fall 2029', 'Fairfax', 'study', [course('CDS 492'), course('FREE 307')]), // 6cr final term + Fairfax #3 -> tuition cliff!
    ]

    const ko = costSignalsOf(semesters, 'ko')
    expect(ko.overloadTerms.map((t) => [t.term, t.credits, t.extraCredits])).toEqual([
      ['Spring 2027', 18, 2],
      ['Fall 2028', 17, 2],
    ])
    expect(ko.summerTerms.map((t) => [t.term, t.credits])).toEqual([['Summer 2027', 6]])
    expect(ko.fairfaxRegularCount).toBe(3)
    expect(ko.fairfaxExtraCost).toBe(true)
    expect(ko.partTimeTerms.map((t) => [t.term, t.credits])).toEqual([['Fall 2027', 9]])
    expect(ko.hasFlags).toBe(true)
    expect(ko.tags).toEqual([
      'Fairfax 3학기+ 본교 학비',
      '정액 초과 추가 학비 +4학점 (2학기)',
      '여름 별도 학비 (1회)',
      '12학점 미만 파트타임 (1학기)',
    ])

    const en = costSignalsOf(semesters, 'en')
    expect(en.tags).toEqual([
      '3rd+ Fairfax: full US tuition',
      'Extra tuition +4cr (2)',
      'Separate summer tuition (1)',
      'Part-time <12cr (1)',
    ])
  })

  test('separates Songdo 12-16 cr band from Fairfax 12-15 cr MK-rate band (T18)', () => {
    const songdo16 = costSignalsOf([sem('Fall 2027', 'Songdo', 'study', [course('CDS 230', 4), course('CDS 301'), course('CDS 302'), course('CDS 303'), course('ENGH 201')])], 'en')
    expect(songdo16.overloadTerms).toEqual([])

    const songdo17 = costSignalsOf([sem('Fall 2027', 'Songdo', 'study', [course('CDS 230', 4), course('CDS 301'), course('CDS 302'), course('CDS 303'), course('ENGH 201'), course('CDS 151', 1)])], 'en')
    expect(songdo17.overloadTerms).toEqual([{ term: 'Fall 2027', credits: 17, campus: 'Songdo', extraCredits: 1 }])
    expect(songdo17.tags).toEqual(['Extra tuition +1cr (1)'])

    const fairfax16 = costSignalsOf([
      sem('Fall 2030', 'Fairfax', 'study', [course('CDS 403', 4), course('CDS 411'), course('CDS 421'), course('FREE 301'), course('FREE 302')]),
      sem('Spring 2031', 'Fairfax', 'study', [course('FREE 303'), course('FREE 304'), course('FREE 305'), course('FREE 306')]),
    ], 'en')
    expect(fairfax16.overloadTerms).toEqual([{ term: 'Fall 2030', credits: 16, campus: 'Fairfax', extraCredits: 1 }])

    const fairfax17 = costSignalsOf([
      sem('Fall 2030', 'Fairfax', 'study', [course('CDS 403', 4), course('CDS 411'), course('CDS 421'), course('FREE 301'), course('FREE 302'), course('CDS 151', 1)]),
      sem('Spring 2031', 'Fairfax', 'study', [course('FREE 303'), course('FREE 304'), course('FREE 305'), course('FREE 306')]),
    ], 'en')
    expect(fairfax17.overloadTerms).toEqual([{ term: 'Fall 2030', credits: 17, campus: 'Fairfax', extraCredits: 2 }])
    expect(fairfax17.tags).toEqual(['Extra tuition +2cr (1)'])
  })

  test('Fairfax summer with courses counts as summer tuition but not as a regular Fairfax semester', () => {
    const semesters = [
      sem('Fall 2027', 'Fairfax', 'study', [course('CDS 302'), course('CDS 303'), course('FREE 301'), course('FREE 302')]),
      sem('Spring 2028', 'Fairfax', 'study', [course('CDS 403'), course('CDS 411'), course('FREE 303'), course('FREE 304')]),
      sem('Summer 2028', 'Fairfax', 'summer', [course('CDS 492')]),
    ]
    const res = costSignalsOf(semesters, 'en')
    expect(res.fairfaxRegularCount).toBe(2)
    expect(res.fairfaxExtraCost).toBe(false)
    expect(res.summerTerms).toHaveLength(1)
    expect(res.tags).toEqual(['Separate summer tuition (1)'])
  })
})

describe('backupPlanFor', () => {
  const prereqs: PrereqMap = {
    'MATH 114': { code: 'MATH 113', minGrade: 'C' },
    'CDS 230': { code: 'CDS 130', minGrade: 'C' },
    'CDS 303': { all: [{ code: 'CDS 130', minGrade: 'C' }, { code: 'MATH 114', minGrade: 'C' }] },
    'CDS 411': { code: 'CDS 230', minGrade: 'C' },
    'CDS 403': { all: [{ code: 'CDS 230', minGrade: 'C' }, { code: 'CDS 303', minGrade: 'C' }] },
    'STAT 350': { code: 'STAT 250', minGrade: 'C' },
    'ENGH 302': { all: [{ code: 'ENGH 101', minGrade: 'C-' }, { code: 'ENGH 201', minGrade: 'D' }] },
    'ECON 306': { code: 'ECON 103', minGrade: 'C' },
  }

  const profileWith = (attempts: AcademicProfile['attempts']): AcademicProfile => ({
    ...emptyProfile(),
    attempts,
  })

  test('identifies next-term bottlenecks vs flexible courses and picks up to 3 eligible non-bottleneck backups', () => {
    const profile = profileWith([
      { code: 'CDS 130', title: '', term: 'Fall 2026', credits: 3, grade: 'A', status: 'completed' },
      { code: 'MATH 113', title: '', term: 'Fall 2026', credits: 4, grade: 'B', status: 'completed' },
      { code: 'STAT 250', title: '', term: 'Fall 2026', credits: 3, grade: null, status: 'in_progress' },
      { code: 'ECON 103', title: '', term: 'Fall 2026', credits: 3, grade: 'D', status: 'completed' }, // D < C minGrade for ECON 306
      { code: 'ENGH 101', title: '', term: 'Fall 2026', credits: 3, grade: 'B+', status: 'completed' },
    ])

    const strategy = makeStrategy([
      sem('Spring 2027', 'Songdo', 'leave', []), // leading leave skipped -> next regular study term is Fall 2027
      sem('Fall 2027', 'Songdo', 'study', [
        course('MATH 114', 4), // unlocks CDS 303 and transitively CDS 403
        course('CDS 230', 3), // unlocks CDS 411 and CDS 403
        course('CDS 151', 1), // flexible
        course('ENGH 201', 3), // unlocks ENGH 302
      ]),
      sem('Spring 2028', 'Songdo', 'study', [
        course('CDS 303', 3), // unmet prereq (needs MATH 114) + bottleneck for CDS 403
        course('STAT 350', 3), // prereq STAT 250 in progress -> ELIGIBLE backup #1
        course('ECON 306', 3), // prereq ECON 103 has D (< C) -> NOT eligible
        course('HIST 100', 3, ['Global History']), // no prereq -> ELIGIBLE backup #2
      ]),
      sem('Fall 2028', 'Fairfax', 'study', [
        course('CDS 411', 3), // unmet prereq (needs CDS 230)
        course('CDS 403', 3), // unmet prereq
        course('ENGH 302', 3), // unmet prereq (needs ENGH 201)
        course('FREE 101', 3, ['Arts'], 'code-fill'), // open Mason Core slot -> ELIGIBLE backup #3
        course('FREE 301', 3, [], 'code-fill'), // 4th candidate -> capped at 3
      ]),
    ])

    const plan = backupPlanFor(strategy, profile, prereqs, 'ko')
    expect(plan.term).toBe('Fall 2027')
    expect(plan.campus).toBe('Songdo')

    // Bottlenecks sorted by unlock count descending
    expect(plan.bottlenecks.map((b) => b.code)).toEqual(['CDS 230', 'MATH 114', 'ENGH 201'])
    expect(plan.bottlenecks.find((b) => b.code === 'MATH 114')?.unlocks.sort()).toEqual(['CDS 303', 'CDS 403'])
    expect(plan.bottlenecks.find((b) => b.code === 'CDS 230')?.unlocks.sort()).toEqual(['CDS 403', 'CDS 411'])
    expect(plan.bottlenecks.find((b) => b.code === 'ENGH 201')?.unlocks).toEqual(['ENGH 302'])
    expect(plan.flexible).toEqual(['CDS 151'])

    // Backups: up to 3, concrete non-bottleneck eligible courses first, then open Mason Core swap
    expect(plan.backups).toHaveLength(3)
    expect(plan.backups.map((b) => b.code)).toEqual(['STAT 350', 'HIST 100', 'FREE 101'])
    expect(plan.backups[0]?.fromTerm).toBe('Spring 2028')
    expect(plan.backups[2]?.reason).toContain('Arts')

    // Checklist covers 48h waitlist override, 12cr full-time backup, hold check, closed-class override + Academic Advisor
    expect(plan.checklist.length).toBeGreaterThanOrEqual(3)
    const joinedKo = plan.checklist.join(' ')
    expect(joinedKo).toMatch(/48시간/)
    expect(joinedKo).toMatch(/12학점/)
    expect(joinedKo).toMatch(/Academic Advisor/)
  })

  test('provides English fallback open-elective backup and checklist on a final single-term strategy', () => {
    const strategy = makeStrategy([
      sem('Spring 2027', 'Fairfax', 'study', [course('CDS 492'), course('CDS 403')]),
    ])
    const plan = backupPlanFor(strategy, emptyProfile(), prereqMapFor('cds-bs').map, 'en')
    expect(plan.term).toBe('Spring 2027')
    expect(plan.bottlenecks).toEqual([])
    expect(plan.flexible).toEqual(['CDS 492', 'CDS 403'])
    expect(plan.backups).toHaveLength(1)
    expect(plan.backups[0]?.code).toBe('Mason Core / Open Elective')
    const joinedEn = plan.checklist.join(' ')
    expect(joinedEn).toMatch(/48-hour/)
    expect(joinedEn).toMatch(/12-credit/)
    expect(joinedEn).toMatch(/Academic Advisor/)
  })

  test('returns empty term when strategy has no courses', () => {
    const plan = backupPlanFor(makeStrategy([sem('Spring 2027', 'None', 'leave', [])]), emptyProfile(), {}, 'ko')
    expect(plan.term).toBeNull()
    expect(plan.backups).toEqual([])
    expect(plan.checklist.length).toBeGreaterThan(0)
  })
})

describe('verified GMU/Mason Korea policies & Patriot Web help i18n', () => {
  test('new tuition and waitlist policies exist and are triggered by KO/EN keywords', () => {
    for (const id of ['tuition-credit-band', 'fairfax-tuition-cliff', 'waitlist-closed-class']) {
      const p = getPolicy(id)
      expect(p, id).toBeDefined()
      expect(p?.confidence).toBe('official')
      expect(p?.checked).toBe('2026-12-07')
    }

    expect(selectPolicyIds('학비 등록금 비용 줄이고 싶어요')).toEqual(
      expect.arrayContaining(['tuition-credit-band', 'fairfax-tuition-cliff']),
    )
    expect(selectPolicyIds('How much does tuition cost at Fairfax?')).toEqual(
      expect.arrayContaining(['tuition-credit-band', 'fairfax-tuition-cliff']),
    )
    expect(selectPolicyIds('수강신청 마감 대기 걸렸어요')).toContain('waitlist-closed-class')
    expect(selectPolicyIds('What if a class is closed or full with a waitlist?')).toContain('waitlist-closed-class')
  })

  test('conditional CPT two-semester and Dean\'s Merit entries exist and are marked confirm/partial', () => {
    for (const id of ['cpt-oips-two-semester', 'deans-merit-conditional']) {
      const p = getPolicy(id)
      expect(p, id).toBeDefined()
      expect(p?.checked).toBe('2026-12-07')
      expect(p?.confidence).toBe('partial')
    }
  })

  test('Patriot Web help paths reflect current Ellucian Student Dashboard navigation in KO and EN', () => {
    const tKo = makeT('ko')
    expect(tKo('land.help1')).toContain('Open Student Dashboard')
    expect(tKo('land.help1')).toContain('View Unofficial Transcript')
    expect(tKo('land.help2')).toContain('Mason Degree Audit')

    const tEn = makeT('en')
    expect(tEn('land.help1')).toContain('Open Student Dashboard')
    expect(tEn('land.help1')).toContain('View Unofficial Transcript')
    expect(tEn('land.help2')).toContain('Mason Degree Audit')
  })
})
