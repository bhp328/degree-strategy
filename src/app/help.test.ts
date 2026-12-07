import { expect, test } from 'vitest'
import { syntheticProfile } from '../ai/testkit'
import { helpSignals, LINKS } from './help'

test('LINKS has no dead pathways-registration URL and only valid https://*.gmu.edu/ URLs', () => {
  const urls = Object.values(LINKS)
  expect(urls.length).toBeGreaterThanOrEqual(6)
  for (const url of urls) {
    expect(url).not.toContain('pathways-registration')
    expect(url).toMatch(/^https:\/\/([a-z0-9-]+\.)*gmu\.edu\//)
  }
  expect(LINKS.stellic).toBe('https://stellic.gmu.edu/')
  expect(LINKS.patriotWeb).toBe('https://patriotweb.gmu.edu/')
  expect(LINKS.waitlists).toBe('https://registrar.gmu.edu/topics/waitlists/')
})

test('no signal for the synthetic student studying as usual', () => {
  expect(helpSignals(syntheticProfile(), { next: 'study' })).toEqual([])
})

test('leave or military answers point to an advisor', () => {
  expect(helpSignals(syntheticProfile(), { next: 'military' })).toEqual(['leave'])
})

test('a bad last term: drop and several F/W', () => {
  const p = syntheticProfile()
  const last = 'Fall 2026'
  p.attempts.push(
    { code: 'ECON 400', title: '', term: last, credits: 3, grade: 'F', status: 'completed' },
    { code: 'ECON 401', title: '', term: last, credits: 3, grade: 'W', status: 'completed' },
    { code: 'ECON 402', title: '', term: last, credits: 3, grade: 'D', status: 'completed' },
  )
  const s = helpSignals(p)
  expect(s).toContain('fails')
  expect(s.some((x) => x === 'gpa-drop' || x === 'low-gpa')).toBe(true)
})
