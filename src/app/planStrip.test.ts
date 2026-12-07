import { describe, expect, it } from 'vitest'
import { cellKind, changeLine, fastest, lossLine, ordinalLabel, ordinals, regularTermsDone, regularTermsLater, shortTerm, stripColumns, type PreviewPlan } from './planStrip'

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
    expect(lossLine([fast, { ...slow, name: '가벼운 부담' }], 'ko')).toBe('가벼운 부담으로 가면 Spring 2030, 3학기 늦어져요.')
    expect(lossLine([fast, { ...slow, name: '표준 속도' }], 'ko')).toBe('표준 속도로 가면 Spring 2030, 3학기 늦어져요.')
    expect(lossLine([fast, slow], 'en')).toContain('3 semesters later')
    expect(lossLine([fast], 'ko')).toBe('')
  })
  it('numbers each study term as the student\'s nth semester', () => {
    const done = regularTermsDone([
      { term: 'Fall 2025', status: 'taken' },
      { term: 'Spring 2026', status: 'taken' },
      { term: 'Summer 2026', status: 'taken' },
      { term: 'Fall 2026', status: 'in_progress' },
      { term: 'Fall 2026', status: 'in_progress' },
    ])
    expect(done).toBe(3)
    expect(ordinals(slow.strip, done)).toEqual([4, null, 5, 6, 7])
    expect(ordinalLabel(8, 'ko')).toBe('8학기째 · 4학년 2학기')
    expect(ordinalLabel(7, 'ko')).toBe('7학기째 · 4학년 1학기')
  })
  it('says what a change did to graduation', () => {
    expect(changeLine('Fall 2030', 'Spring 2031', 'ko')).toBe('Fall 2030 → Spring 2031, 1학기 늦어졌어요.')
    expect(changeLine('Spring 2031', 'Fall 2030', 'ko')).toBe('Spring 2031 → Fall 2030, 1학기 빨라졌어요.')
    expect(changeLine('Fall 2030', 'Fall 2030', 'ko')).toContain('그대로')
  })
})
