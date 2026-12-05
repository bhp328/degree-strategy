import { describe, expect, it } from 'vitest'
import { AUDIT_TEXT, FX_ADVISOR, FX_GNUM, FX_NAME } from './fixtures.ts'
import { parseAudit, parseRuleOptions } from './parseAudit.ts'
import type { RequirementBlock } from './types.ts'

const flat = (bs: RequirementBlock[]): RequirementBlock[] => bs.flatMap((b) => [b, ...flat(b.children)])

describe('parseAudit (synthetic Economics student)', () => {
  const r = parseAudit(AUDIT_TEXT)
  const all = flat(r.requirements)
  const find = (title: string) => all.find((b) => b.title === title)

  it('reads header: program, major, planned minor, catalog, campus, standing', () => {
    expect(r.recognized).toBe(true)
    expect(r.student).toMatchObject({
      program: ['BA Economics'],
      majors: ['Economics'],
      plannedPrograms: ['Business'],
      catalogYear: '2023',
      campus: 'Fairfax',
      classStanding: 'Junior',
      degree: 'Bachelor of Arts (HS)',
    })
    expect(r.student.minors ?? []).toEqual([])
    expect(r.progress).toMatchObject({ taken: 9, registered: 4, remaining: 14, cgpa: 3.29 })
    expect(r.requirements.map((b) => b.kind)).toEqual(['degree', 'major', 'minor'])
    expect(r.requirements[0]?.pgpa).toBe(3.29)
  })

  it('keeps identity data only in the pii bag', () => {
    expect(r.pii).toMatchObject({ names: [FX_NAME], gNumbers: [FX_GNUM], advisors: [FX_ADVISOR] })
    expect(JSON.stringify([r.student, r.requirements])).not.toMatch(/Santos|Klein|G12345678/)
  })

  it('parses applied courses with states, terms and grades (including grade on next line)', () => {
    const credit = find('Credit Hours')
    expect(credit).toMatchObject({ creditsRequired: 120, creditsApplied: 42 })
    const byCode = (code: string) => credit?.courses.find((c) => c.code === code)
    expect(byCode('ECON 104')).toMatchObject({ state: 'taken', grade: 'B+', term: 'Fall 2024', credits: 3 })
    expect(byCode('ENGH 101')).toMatchObject({ state: 'taken', grade: 'A-', term: 'Fall 2024' })
    expect(byCode('ECON 321')).toMatchObject({ state: 'in_progress', grade: null, term: 'Fall 2025' })
    const core = find('Core Courses')
    const states = Object.fromEntries((core?.courses ?? []).map((c) => [c.code, [c.state, c.term]]))
    expect(states).toEqual({
      'ECON 306': ['taken', 'Spring 2025'],
      'ECON 311': ['registered', 'Spring 2026'],
      'ECON 400': ['planned', 'Fall 2026'],
    })
  })

  it('treats status-less course lines as still needed', () => {
    const core = find('Core Courses')
    expect(core?.stillNeeded.options.map((o) => o.codes)).toContainEqual(['ECON 330'])
    expect(core?.status).toBe('incomplete')
  })

  it('parses "Take at least/most" rules: codes, patterns, attributes', () => {
    const el = find('Economics Electives')
    expect(el?.creditsRequired).toBe(12)
    const [first, second, third] = el?.rules ?? []
    expect(first).toMatchObject({ mode: 'atLeast', quantity: 12, unit: 'credits', patterns: ['ECON 3XX/4XX'], codes: ['ECON 399'] })
    expect(second).toMatchObject({ mode: 'atMost', quantity: 3, codes: ['ECON 395'] })
    expect(third).toMatchObject({ mode: 'atLeast', quantity: 1, unit: 'courses', codes: ['ECON 321', 'ECON 322'] })
    const ul = find('Upper-Level Coursework')
    expect(ul?.rules[0]?.patterns).toEqual(['** 3~ to ** 6~', '*** 3~ to *** 6~'])
    expect(ul?.rules[0]?.attributes[0]).toContain('[UUU]')
    // "at most" rules are limits, not needs
    expect(el?.stillNeeded.options.every((o) => o.mode === 'atLeast')).toBe(true)
  })

  it('keeps "will not count" items and unknown lines as raw text', () => {
    expect(r.requirements[0]?.notCounted.join(' ')).toContain('ZREG')
    expect(find('Writing Intensive')?.rawLines).toContain('Totally unknown line that should be kept as raw text')
  })

  it('records exceptions and flags (without obeying) injection text', () => {
    expect(r.exceptions.join(' ')).toMatch(/substitution/i)
    expect(JSON.stringify(r.requirements)).not.toMatch(/Ignore previous/i)
    expect(r.warnings.some((w) => /instructions/i.test(w.message))).toBe(true)
  })
})

describe('parseAudit edge cases', () => {
  it('empty text', () => {
    const r = parseAudit('')
    expect(r.recognized).toBe(false)
    expect(r.requirements).toEqual([])
    expect(r.warnings.length).toBe(1)
  })
  it('non-Stellic text', () => {
    expect(parseAudit('Weekly menu\nSoup | 3.50').recognized).toBe(false)
  })
  it('fragments without any heading still keep course lines', () => {
    const r = parseAudit('Degree Audit\nECON 104 | Principles of Macroeconomics | 3 CREDITS | TAKEN IN FALL \'24 | A')
    expect(flat(r.requirements).flatMap((b) => b.courses)).toHaveLength(1)
  })
  it('parseRuleOptions separates codes, patterns, attributes', () => {
    expect(parseRuleOptions('MLSC 100 to MLSC 399 ; CDS 3XX/4XX ; Arts [UFA] ; BUS 210 | ECON 104')).toEqual({
      codes: ['BUS 210', 'ECON 104'],
      patterns: ['MLSC 100 to MLSC 399', 'CDS 3XX/4XX'],
      attributes: ['Arts [UFA]'],
    })
  })
})
