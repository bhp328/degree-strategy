import { expect, test } from 'vitest'
import { runAnalysis, type Transport } from './pipeline'
import type { AnalyzeRequest, ApiResult, ReviseRequest, ReviseResponse, Strategy, StrategyResponse } from './schema'
import { completePlan, freeCodes, sem, strat, syntheticProfile } from './testkit'

const profile = syntheticProfile()
const meta = (provider = 'fake') => ({ provider, model: 'm', latencyMs: 1 })
const GOAL = 'Fall 2027 인턴십 때문에 한 학기 쉬고 싶어. 졸업은 최대한 안 늦추고, 마지막 두 학기는 Fairfax에서 보내고 싶어.'
const OPTS = { asOf: '2026-12-06', lang: 'ko' as const }

const analysisOf = (strategies: Strategy[], extra: Partial<StrategyResponse> = {}): ApiResult<StrategyResponse> => ({
  ok: true,
  meta: meta(),
  data: { understanding: 'u', findings: [], strategies, recommendation: { strategyId: strategies[0]?.id ?? 'A', why: 'w' }, nextActions: [], advisorQuestions: [], ...extra },
})
const reviseOf = (strategies: Strategy[]): ApiResult<ReviseResponse> => ({
  ok: true,
  meta: meta('repair'),
  data: { understanding: 'u', strategies, changes: [], recommendation: { strategyId: strategies[0]?.id ?? 'A', why: 'w' }, nextActions: [], advisorQuestions: [] },
})
/** A plan that satisfies the Fall 2027 leave and the Fairfax-last-two rules. */
const goodPlan = (id: string) => completePlan(id, (t) => (t >= 'Fall 2029' || t === 'Spring 2030' ? 'Fairfax' : 'Songdo'), 'Fall 2027')
const fairfaxTail = (id: string) => completePlan(id, (t) => (t === 'Spring 2030' || t === 'Fall 2029' ? 'Fairfax' : 'Songdo'), 'Fall 2027')

function fake(analyze: ApiResult<StrategyResponse>, revisions: ApiResult<ReviseResponse>[]) {
  const calls: ReviseRequest[] = []
  const transport: Transport = {
    analyze: async (_req: AnalyzeRequest) => analyze,
    revise: async (req) => {
      calls.push(req)
      return revisions[Math.min(calls.length - 1, revisions.length - 1)] ?? { ok: false, error: 'none', message: 'none' }
    },
  }
  return { transport, calls }
}

test('a clean answer needs no repair call', async () => {
  const { transport, calls } = fake(analysisOf([fairfaxTail('A'), fairfaxTail('B')]), [])
  const res = await runAnalysis(profile, GOAL, transport, OPTS)
  expect(res.ok && res.state.validation.severe).toEqual([])
  expect(calls).toHaveLength(0)
})

test('one short strategy: the repair request is prescriptive and the result has two complete strategies', async () => {
  const short = strat('A', [sem('Spring 2027', 'Songdo', 'study', freeCodes(5)), sem('Fall 2027', 'Other', 'leave', [])])
  const { transport, calls } = fake(analysisOf([short]), [reviseOf([fairfaxTail('A'), fairfaxTail('B')])])
  const res = await runAnalysis(profile, GOAL, transport, OPTS)
  expect(calls).toHaveLength(1)
  expect(calls[0]?.mode).toBe('repair')
  expect(calls[0]?.issues?.join('\n')).toMatch(/ACTION append exactly these terms after Fall 2027: Spring 2028 \(Songdo, study, 15 cr\); Fall 2028 \(Songdo, study, 12 cr\)/)
  expect(calls[0]?.issues?.join('\n')).toMatch(/ACTION add ONE new strategy, id "B"/)
  expect(res.ok && res.state.response.strategies.map((s) => s.id)).toEqual(['A', 'B'])
  expect(res.ok && res.state.validation.severe).toEqual([])
  expect(res.ok && res.state.repairRounds).toBe(1)
})

test('up to two repair rounds; the second recomputes what is still missing', async () => {
  const short = strat('A', [sem('Spring 2027', 'Songdo', 'study', freeCodes(5)), sem('Fall 2027', 'None', 'leave', [])])
  const partial = completePlan('A', () => 'Songdo', 'Fall 2027')
  partial.semesters = partial.semesters.slice(0, 5) // still 15 credits and the last term short
  const { transport, calls } = fake(analysisOf([short, fairfaxTail('B')]), [reviseOf([partial]), reviseOf([fairfaxTail('A')])])
  const res = await runAnalysis(profile, GOAL, transport, OPTS)
  expect(calls).toHaveLength(2)
  expect(calls[1]?.issues?.join('\n')).toMatch(/ACTION append exactly these terms after Spring 2029/)
  expect(res.ok && res.state.validation.severe).toEqual([])
  expect(res.ok && res.state.repairRounds).toBe(2)
})

test('a repair that makes a strategy worse is not kept', async () => {
  const short = strat('A', [sem('Spring 2027', 'Songdo', 'study', freeCodes(5)), sem('Fall 2027', 'None', 'leave', [])])
  const worse = strat('A', [sem('Spring 2027', 'Songdo', 'study', ['FREE 300'])])
  const { transport } = fake(analysisOf([short, fairfaxTail('B')]), [reviseOf([worse])])
  const res = await runAnalysis(profile, GOAL, transport, OPTS)
  expect(res.ok && res.state.response.strategies[0]?.semesters).toHaveLength(2)
  expect(res.ok && res.state.repaired).toBe(false)
})

test('a provider throttle stops the repair loop at once', async () => {
  const short = strat('A', [sem('Spring 2027', 'Songdo', 'study', freeCodes(5)), sem('Fall 2027', 'None', 'leave', [])])
  const { transport, calls } = fake(analysisOf([short, fairfaxTail('B')]), [{ ok: false, error: 'quota', message: 'http_429' }])
  const res = await runAnalysis(profile, GOAL, transport, OPTS)
  expect(calls).toHaveLength(1)
  expect(res.ok && res.state.validation.severe.join('\n')).toMatch(/does not reach graduation/)
  expect(res.ok && res.state.response.strategies).toHaveLength(2) // the incomplete strategy is kept, flagged as short
})

test('no new repair round starts after the time budget', async () => {
  const short = strat('A', [sem('Spring 2027', 'Songdo', 'study', freeCodes(5)), sem('Fall 2027', 'None', 'leave', [])])
  let t = 0
  const { transport, calls } = fake(analysisOf([short, fairfaxTail('B')]), [{ ok: false, error: 'ai_unavailable', message: 'x' }])
  await runAnalysis(profile, GOAL, transport, { ...OPTS, now: () => (t += 100_000), repairBudgetMs: 90_000 })
  expect(calls).toHaveLength(1)
})

test('a campus rule the model keeps ignoring is applied by code and disclosed in the risks', async () => {
  const wrong = () => completePlan('A', () => 'Songdo', 'Fall 2027')
  const { transport } = fake(analysisOf([wrong(), { ...wrong(), id: 'B' }]), [reviseOf([wrong(), { ...wrong(), id: 'B' }])])
  const res = await runAnalysis(profile, GOAL, transport, OPTS)
  if (!res.ok) throw new Error('expected ok')
  const a = res.state.response.strategies[0]!
  expect(a.semesters.filter((m) => m.campus === 'Fairfax').map((m) => m.term)).toEqual(['Fall 2029', 'Spring 2030'])
  expect(a.risks.at(-1)?.text).toMatch(/Fall 2029, Spring 2030.*Fairfax/)
  expect(res.state.validation.severe).toEqual([])
})

test('empty strategies are dropped and the leave term shows campus None', async () => {
  const empty = strat('C', [sem('Spring 2027', 'Songdo', 'study', [])])
  const { transport } = fake(analysisOf([goodPlan('A'), fairfaxTail('B'), empty]), [])
  const res = await runAnalysis(profile, GOAL, transport, OPTS)
  if (!res.ok) throw new Error('expected ok')
  expect(res.state.response.strategies.map((s) => s.id)).toEqual(['A', 'B'])
  expect(res.state.response.strategies[0]?.semesters.find((m) => m.term === 'Fall 2027')).toMatchObject({ kind: 'leave', campus: 'None' })
})

test('constraints echoed by the model are enforced even when the goal text is unusual', async () => {
  const echoed = analysisOf([fairfaxTail('A'), fairfaxTail('B')], { constraints: { fairfaxTerms: ['Fall 2028'] } })
  const { transport, calls } = fake(echoed, [reviseOf([fairfaxTail('A'), fairfaxTail('B')])])
  const res = await runAnalysis(profile, 'Please plan my degree', transport, OPTS)
  expect(calls[0]?.issues).toEqual(['[A] ACTION set campus "Fairfax" on: Fall 2028.', '[B] ACTION set campus "Fairfax" on: Fall 2028.'])
  expect(res.ok && res.state.constraints.fairfaxTerms).toEqual(['Fall 2028'])
})
