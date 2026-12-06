import { expect, test } from 'vitest'
import { syntheticProfile } from '../ai/testkit'
import { computeFindings, isPlaceholderCode } from './findings'

const profile = syntheticProfile()
const plan = [{ term: 'Spring 2027', courses: ['FREE 100', 'FREE 101', 'FREE 102', 'FREE 300', 'UFA 101', 'ZZZZ 999'].map((code) => ({ code, credits: 3 })) }]

test('placeholder and attribute-tag codes are not courses', () => {
  expect(isPlaceholderCode('FREE 100')).toBe(true)
  expect(isPlaceholderCode('UFA 101')).toBe(true)
  expect(isPlaceholderCode('XYZ 101', new Set(['XYZ']))).toBe(true)
  expect(isPlaceholderCode('ECON 306')).toBe(false)
})

test('free-elective placeholders and attribute codes never become "unclear requirement" findings', () => {
  const found = computeFindings(profile, { plan, lang: 'ko' })
  const flagged = found.flatMap((f) => f.codes ?? [])
  for (const code of ['FREE 100', 'FREE 101', 'FREE 102', 'FREE 300', 'UFA 101']) expect(flagged).not.toContain(code)
  expect(found.some((f) => f.id.startsWith('unclear:FREE') || f.id.includes('UFA'))).toBe(false)
})

test('a real course outside the audit is still reported', () => {
  const found = computeFindings(profile, { plan, lang: 'ko' })
  expect(found.flatMap((f) => f.codes ?? [])).toContain('ZZZZ 999')
})
