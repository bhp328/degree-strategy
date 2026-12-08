import { describe, expect, it } from 'vitest'
import { decisionCalendar, fmtDate, prevRegular } from './calendar'
import { waitlistAlternatives } from './masonCore'

const sems = [
  { term: 'Spring 2027', kind: 'study', campus: 'Songdo' },
  { term: 'Fall 2027', kind: 'leave', campus: null },
  { term: 'Spring 2028', kind: 'leave', campus: null },
  { term: 'Spring 2029', kind: 'study', campus: 'Songdo' },
  { term: 'Fall 2030', kind: 'study', campus: 'Fairfax' },
  { term: 'Spring 2031', kind: 'study', campus: 'Fairfax' },
]
const base = { lang: 'ko' as const, nextTerm: 'Spring 2027', semesters: sems, gradTerm: 'Spring 2031', earned: 15, inProgress: 16, mkStudent: true, military: true }

describe('decisionCalendar', () => {
  it('lists dated decisions in order for a Songdo student going to the army', () => {
    const items = decisionCalendar({ ...base, today: '2026-12-08', gpa: 3.73, waitlisted: ['COS 301'], gate: { code: 'MATH 114', minGrade: 'C', unlocks: 'MATH 203' } })
    const what = items.map((x) => x.what).join('\n')
    expect(items[0]?.date).toBe('2026-12-13')
    expect(what).toMatch(/Dean's Merit/)
    expect(what).toMatch(/MATH 114 성적 확인: C 이상/)
    expect(items.find((x) => x.date === '2027-03-01')?.what).toMatch(/COS 301 대기/)
    expect(what).toMatch(/군휴학/)
    expect(what).toMatch(/Fairfax Transition Application/)
    expect(items.find((x) => /졸업 신청/.test(x.what))?.date).toBe('2030-11-01')
    const dated = items.map((x) => x.date).filter(Boolean) as string[]
    expect(dated.slice(0, 4)).toEqual([...dated.slice(0, 4)].sort())
  })
  it('does not call an internship leave enlisting', () => {
    const items = decisionCalendar({ ...base, military: false, today: '2026-12-08', gpa: 3.4 })
    expect(items.map((x) => `${x.when ?? ''} ${x.what}`).join('\n')).not.toMatch(/입대|군휴학/)
  })
  it("skips Dean's Merit below 3.5 or after the deadline", () => {
    expect(decisionCalendar({ ...base, today: '2026-12-08', gpa: 3.4 }).some((x) => /Dean/.test(x.what))).toBe(false)
    expect(decisionCalendar({ ...base, today: '2026-12-14', gpa: 3.9 }).some((x) => /Dean/.test(x.what))).toBe(false)
  })
  it('formats dates and terms', () => {
    expect(fmtDate('2026-12-13', 'ko', 2026)).toBe('12/13 (일)')
    expect(prevRegular('Spring 2027')).toBe('Fall 2026')
    expect(prevRegular('Fall 2030')).toBe('Spring 2030')
  })
})

describe('waitlistAlternatives', () => {
  it('backs up COS 301 with same-requirement courses on the Spring 2027 Songdo list', () => {
    const alts = waitlistAlternatives('COS 301', 'Spring 2027', new Set())
    expect(alts.length).toBeGreaterThan(0)
    for (const a of alts) {
      expect(a.cats).toContain('UNSO')
      expect(a.atSongdo).toBe(true)
    }
    expect(alts.map((a) => a.code)).not.toContain('COS 301')
  })
  it('skips excluded courses', () => {
    const first = waitlistAlternatives('COS 301', 'Spring 2027', new Set())[0]!.code
    expect(waitlistAlternatives('COS 301', 'Spring 2027', new Set([first])).map((a) => a.code)).not.toContain(first)
  })
})
