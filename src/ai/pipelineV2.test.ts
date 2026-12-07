import { expect, test } from 'vitest'
import { runAnalysisV2 } from './pipelineV2'
import type { Transport } from './pipeline'
import type { AdviseRequest } from './schema'
import { syntheticProfile } from './testkit'

/** A fake counselor that returns a Korean thesis whatever the language, and no findings of its own. */
const fake = (seen: AdviseRequest[] = []): Transport => ({
  analyze: async () => ({ ok: false, error: 'x', message: 'x' }),
  revise: async () => ({ ok: false, error: 'x', message: 'x' }),
  advise: async (req) => {
    seen.push(req)
    return {
      ok: true,
      data: {
        understanding: 'u',
        findings: [],
        options: req.candidates.map((c) => ({ id: c.id, thesis: '한국어 설명', pros: [{ text: 'English pro', basis: 'estimate' }], cons: [], risks: [] })),
        recommendation: { strategyId: req.candidates[0]?.id ?? '', why: 'w' },
        nextActions: [],
        advisorQuestions: [],
      },
      meta: { provider: 'fake', model: 'fake', latencyMs: 1 },
    } as never
  },
})

test('English goal with Fairfax: rules, core cross-check and plan totals are added by code; no Korean prose', async () => {
  const r = await runAnalysisV2(syntheticProfile(), 'I want my last two semesters at Fairfax, at most 15 credits a term.', fake(), { asOf: '2026-12-06', lang: 'en' })
  expect(r.ok).toBe(true)
  if (!r.ok) return
  const res = r.state.response
  expect(res.findings.map((f) => f.title)).toEqual(expect.arrayContaining(['Fairfax: two-semester rule and application', expect.stringMatching(/^Major core not in your audit: .*ECON 309/)]))
  expect(res.advisorQuestions.some((q) => /6-7 or 7-8/.test(q))).toBe(true)
  for (const s of res.strategies) {
    expect(s.thesis).not.toMatch(/[가-힯]/)
    expect(s.pros[0]?.text).toMatch(/^Adds up to \d+ credits \(covers the 78 still needed\)/)
    expect(s.semesters.filter((m) => m.kind === 'study' && !m.term.startsWith('Summer')).every((m) => m.courses.reduce((n, c) => n + c.credits, 0) <= 15)).toBe(true)
  }
})

test('no Fairfax request: no Fairfax rule note', async () => {
  const r = await runAnalysisV2(syntheticProfile(), 'Plan my next semesters.', fake(), { asOf: '2026-12-06', lang: 'en' })
  expect(r.ok && r.state.response.findings.some((f) => f.title.startsWith('Fairfax:'))).toBe(false)
})

test('auditor B1/B8 regressions: ignores unmentioned echoed constraints and drops hallucinated codes in nextActions/questions/why', async () => {
  const hallucinating: Transport = {
    analyze: async () => ({ ok: false, error: 'x', message: 'x' }),
    revise: async () => ({ ok: false, error: 'x', message: 'x' }),
    advise: async (req) => ({
      ok: true,
      data: {
        understanding: 'u',
        constraints: { leaveTerms: ['Fall 2027'], fairfaxTerms: [], lastNTermsCampus: { n: 2, campus: 'Fairfax' } },
        findings: [],
        options: req.candidates.map((c) => ({ id: c.id, thesis: 'ok', pros: [], cons: [], risks: [] })),
        recommendation: { strategyId: req.candidates[0]?.id ?? '', why: 'Take XYZ 999 next term.' },
        nextActions: ['Register for CDS 999 right away', 'Check Mason email daily for 48h waitlist overrides'],
        advisorQuestions: ['Should I take FAKE 404?', 'Am I on the 6-7 or 7-8 plan?'],
      },
      meta: { provider: 'fake', model: 'fake', latencyMs: 1 },
    }) as never,
  }
  const r = await runAnalysisV2(
    syntheticProfile(),
    '빨리 졸업하고 싶어요.',
    hallucinating,
    { asOf: '2026-12-06', lang: 'ko', preset: { leaveTerms: [], fairfaxTerms: [], noFairfax: true } },
  )
  expect(r.ok).toBe(true)
  if (!r.ok) return
  expect(r.state.constraints.leaveTerms).toEqual([])
  expect(r.state.constraints.lastN).toBeUndefined()
  expect(r.state.constraints.noFairfax).toBe(true)
  expect(r.state.response.recommendation.why).toBe('')
  expect(r.state.response.nextActions).toEqual(['Check Mason email daily for 48h waitlist overrides'])
  expect(r.state.response.advisorQuestions).not.toContain('Should I take FAKE 404?')
})
