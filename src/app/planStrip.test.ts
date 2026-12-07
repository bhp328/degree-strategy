import { describe, expect, it } from 'vitest'
import { cellKind, fastest, lossLine, regularTermsLater, shortTerm, stripColumns, type PreviewPlan } from './planStrip'

const plan = (id: string, grad: string, maxLoad: number, terms: [string, string, string][]): PreviewPlan => ({
  id,
  name: id,
  graduationTerm: grad,
  maxLoad,
  strip: terms.map(([term, kind, campus]) => ({ term, kind, campus })),
})

const fast = plan('fast', 'Fall 2028', 18, [['Spring 2027', 'study', 'Songdo'], ['Summer 2027', 'summer', 'Songdo'], ['Fall 2027', 'study', 'Songdo'], ['Spring 2028', 'study', 'Fairfax'], ['Fall 2028', 'study', 'Fairfax']])
const slow = plan('slow', 'Spring 2030', 12, [['Spring 2027', 'study', 'Songdo'], ['Fall 2027', 'leave', 'None'], ['Spring 2028', 'study', 'Songdo'], ['Fall 2029', 'study', 'Fairfax'], ['Spring 2030', 'study', 'Fairfax']])

describe('plan strip', () => {
  it('shares one sorted column per term across plans', () => {
    expect(stripColumns([slow, fast])).toEqual(['Spring 2027', 'Summer 2027', 'Fall 2027', 'Spring 2028', 'Fall 2028', 'Fall 2029', 'Spring 2030'])
  })
  it('draws Fairfax, summer and away terms differently', () => {
    expect(fast.strip.map(cellKind)).toEqual(['study', 'summer', 'study', 'fx', 'fx'])
    expect(cellKind(slow.strip[1])).toBe('leave')
    expect(cellKind(undefined)).toBe('none')
    expect(shortTerm('Summer 2027')).toBe('Su27')
  })
  it('says the slowest plan as semesters lost', () => {
    expect(regularTermsLater('Fall 2028', 'Spring 2030')).toBe(3)
    expect(regularTermsLater('Spring 2029', 'Summer 2029')).toBe(1)
    expect(regularTermsLater('Fall 2028', 'Fall 2028')).toBe(0)
    expect(fastest([slow, fast])?.id).toBe('fast')
    expect(lossLine([fast, slow], 'ko')).toBe('학기당 최대 12학점으로 가면 Spring 2030, 3학기 늦어져요.')
    expect(lossLine([fast, slow], 'en')).toContain('3 semesters later')
    expect(lossLine([fast], 'ko')).toBe('')
  })
})
