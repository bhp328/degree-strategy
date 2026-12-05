import { expect, test } from 'vitest'
import { buildContextPayload } from './context'
import { resolveProgram } from './knowledge'
import { buildProfile } from '../lib/profile'
import { AUDIT_TEXT, TRANSCRIPT_TEXT } from '../lib/fixtures'

test('an old transcript does not make a past term the plan start', () => {
  const profile = buildProfile({ transcriptText: TRANSCRIPT_TEXT, auditText: AUDIT_TEXT })
  expect(buildContextPayload(profile, 'Plan next semester', { asOf: '2026-12-05' }).standing.nextTerm).toBe('Spring 2027')
})

test.each([
  ['BS Computational&Data Sciences', 'cds-bs'],
  ['Business BS', 'business-bs'],
  ['Computer Game Design BFA', 'game-bfa'],
  ['Computational and Data Sciences BS', 'cds-bs'],
  ['Conflict Analysis and Resolution BA', 'conf-ba'],
  ['Conflict Analysis and Resolution BS', 'conf-bs'],
  ['Economics BA', 'econ-ba'],
  ['Economics BS', 'econ-bs'],
  ['Global Affairs BA', 'gloa-ba'],
])('%s selects the matching program', (name, id) => {
  expect(resolveProgram({ program: [], majors: [name], minors: [] })?.id).toBe(id)
})
