import { expect, test } from 'vitest'
import { orderFindings } from './findingOrder'
import type { Finding } from './model'

const f = (id: string, severity: Finding['severity'], over: Partial<Finding> = {}): Finding => ({ id, kind: 'risk', title: id, detail: '', basis: 'audit', severity, local: id.startsWith('local:'), ...over })

test('the Fairfax policy reminder is pushed behind findings from the student\'s own records and marked general', () => {
  const out = orderFindings([
    f('local:fairfax-gate', 'high', { basis: 'official' }),
    f('local:pace', 'low'),
    f('local:bottleneck:MATH 214', 'medium'),
    f('local:already-satisfied:ECON 101', 'low'),
    f('local:gpa-thin-margin', 'medium'),
  ])
  expect(out.map((x) => x.id)).toEqual(['local:bottleneck:MATH 214', 'local:gpa-thin-margin', 'local:already-satisfied:ECON 101', 'local:pace', 'local:fairfax-gate'])
  expect(out.at(-1)?.generic).toBe(true)
  expect(out[0]?.generic).toBe(false)
})

test('an AI policy restatement is general, one that names a course or term is personal', () => {
  const out = orderFindings([
    f('ai:0', 'high', { basis: 'official', title: 'Fairfax 전환 조건', detail: '정규 두 학기가 필요해요' }),
    f('ai:1', 'medium', { basis: 'official', title: 'MATH 214 선수과목', detail: '' }),
  ])
  expect(out.map((x) => [x.id, x.generic])).toEqual([['ai:1', false], ['ai:0', true]])
})
