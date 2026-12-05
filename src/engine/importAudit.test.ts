import { describe, expect, it } from 'vitest'
import { parseAuditHints, parseAuditText } from './importAudit'

// Synthetic text in the shape of a Stellic audit export (fake student, fake grades).
const SAMPLE = `Alex Student
G00000000
Level
Freshman
Campus
GMU Korea
36 1 BS Computational&Data Sciences [SC-BS-CDS]
30Credit Hours
ACCT 203 Survey of Accounting 3 CREDITS
CURRENTLY TAKING IN FALL '26
CDS 101 Intro Computatnl/Data Sciences 3 CREDITS TAKEN IN SPRING '26 A
CDS 102 Intro Comp/Data Sciences Lab 1 CREDITS TAKEN IN SPRING '26
A-
Take at least 1 course that matches the following:
CDS 101 with attributeNatural Science with Lab [UNSL],orNatural Science
Overview [UNSO]
CDS 101 Intro Computatnl/Data Sciences 3 CREDITS
TAKEN IN SPRING '26 A
CDS 101 CDS 102 CDS 201 CDS 205 CDS 251 CDS 292 CDS 321 CDS 351 CDS 403
MATH 113 Analytic Geometry/Calculus I 4 CREDITS TAKEN IN SPRING '26
B+
MATH 114 Analytic Geom and Calc II 4 CREDITS
CURRENTLY TAKING IN FALL '26
HIST 125 Intro to World History 3 CREDITS TAKEN IN FALL '25 W
Applied Version: Catalog 2025  •  BS  •  Undergraduate
`

describe('parseAuditText', () => {
  const r = parseAuditText(SAMPLE)
  const by = Object.fromEntries(r.records.map((x) => [x.code, x]))

  it('finds each course once', () => {
    expect(Object.keys(by).sort()).toEqual(['ACCT 203', 'CDS 101', 'CDS 102', 'MATH 113', 'MATH 114'])
    expect(r.skippedDuplicates).toBe(1)
  })

  it('reads status, credits, term and grade (including grade on the next line)', () => {
    expect(by['CDS 101']).toMatchObject({ status: 'completed', credits: 3, grade: 'A', term: { season: 'Spring', year: 2026 } })
    expect(by['CDS 102']).toMatchObject({ credits: 1, grade: 'A-' })
    expect(by['MATH 113'].grade).toBe('B+')
    expect(by['MATH 114']).toMatchObject({ status: 'in-progress', term: { season: 'Fall', year: 2026 }, grade: undefined })
  })

  it('does not swallow requirement text into titles', () => {
    expect(by['CDS 101'].title).toBe('Intro Computatnl/Data Sciences')
  })

  it('skips withdrawn courses with a note', () => {
    expect(by['HIST 125']).toBeUndefined()
    expect(r.notes.join(' ')).toMatch(/HIST 125.*withdrawn/)
  })

  it('explains when nothing is recognised', () => {
    expect(parseAuditText('hello world').notes[0]).toMatch(/No course lines/)
  })

  it('reads header hints', () => {
    expect(parseAuditHints(SAMPLE)).toEqual({ program: 'BS Computational&Data Sciences', catalog: '2025', campus: 'GMU Korea' })
  })
})
