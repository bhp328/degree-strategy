import { expect, test } from 'vitest'
import { stripPii } from './stripPii'
import { emptyProfile } from './types'

test('removes the identity bag and scrubs it from every other string without touching the original', () => {
  const p = emptyProfile()
  p.pii = { names: ['Minsu Kim'], gNumbers: ['G01234567'], emails: ['minsu@example.com'], advisors: ['Dana Lee'] }
  p.exceptions = ['Waiver approved by Dana Lee for Minsu Kim (G01234567)', 'write minsu@example.com']
  p.warnings = [{ source: 'audit', message: 'Student Kim, Minsu appears twice' }]
  p.attempts = [{ code: 'ECON 101', title: 'Principles', term: 'Fall 2025', credits: 3, grade: 'A', status: 'completed' }]
  const out = stripPii(p)
  const json = JSON.stringify(out)
  for (const secret of ['Minsu', 'Kim', 'G01234567', 'minsu@example.com', 'Dana', 'Lee']) expect(json).not.toContain(secret)
  expect(out.pii).toEqual({ names: [], gNumbers: [], emails: [], advisors: [] })
  expect(out.attempts[0]).toMatchObject({ code: 'ECON 101', grade: 'A' })
  expect(p.pii.names).toEqual(['Minsu Kim'])
  expect(p.exceptions[0]).toContain('Minsu')
})
