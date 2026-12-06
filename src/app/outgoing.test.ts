import { expect, test } from 'vitest'
import { buildAnalyzeRequest } from '../ai/context'
import { syntheticProfile } from '../ai/testkit'
import { L_IDS, describeOutgoing } from './outgoing'

const req = buildAnalyzeRequest(syntheticProfile(), 'Plan my next semesters. Contact minsu@example.com', { asOf: '2026-12-06', lang: 'en' })

test('every field of the real request context has a line in the panel', () => {
  const ids = new Set(describeOutgoing(req, 'en').map((i) => i.id))
  for (const key of Object.keys(req.context)) if (key !== 'ruleChars') expect(L_IDS.has(key), `no label for context.${key}`).toBe(true)
  for (const id of ['goal', 'asOf', 'student', 'standing', 'completed', 'remaining']) expect(ids.has(id)).toBe(true)
})

test('the panel lists real values and nothing identifying', () => {
  const text = JSON.stringify(describeOutgoing(req, 'ko'))
  expect(text).not.toContain('minsu@example.com')
  expect(text).toMatch(/GPA/)
})
