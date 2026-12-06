import { expect, test } from 'vitest'
import { syntheticProfile } from '../ai/testkit'
import { computeStanding } from '../lib/engine'
import { makeT } from './i18n'
import { creditRingLabel } from './ring'

const profile = syntheticProfile()

test('the credit ring label reads earned / required, never reversed', () => {
  const earned = computeStanding(profile.attempts).earnedCredits
  for (const lang of ['ko', 'en'] as const) {
    const label = creditRingLabel(profile, makeT(lang))
    expect(label).toContain(`${earned} / 120`)
    expect(label).not.toContain(`120 / ${earned}`)
  }
})

test('the label says what it counts: transcript earned credits, in-progress excluded', () => {
  expect(creditRingLabel(profile, makeT('ko'))).toMatch(/성적표 기준, 수강 중 \d+학점 제외/)
  expect(creditRingLabel(profile, makeT('en'))).toMatch(/transcript basis/)
})

test('a different audit-applied total is stated separately', () => {
  const root = profile.requirements.find((b) => b.kind === 'degree') ?? profile.requirements[0]!
  const clone = { ...profile, requirements: [{ ...root, creditsApplied: 99 }, ...profile.requirements.filter((b) => b !== root)] }
  expect(creditRingLabel(clone, makeT('ko'))).toMatch(/Degree Audit에 반영된 학점은 99학점/)
})
