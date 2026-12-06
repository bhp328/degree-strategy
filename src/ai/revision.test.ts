import { expect, test } from 'vitest'
import { courseDiff } from './diff'
import { nearDuplicate, shapeOf, firstUniqueClaim } from './compare'
import { constraintsForRequest, restoreState, runAnalysis, runRevision, type Transport } from './pipeline'
import { emptyConstraints } from './constraints'
import type { AnalyzeRequest, ApiResult, ReviseRequest, ReviseResponse, Strategy, StrategyResponse } from './schema'
import { diffStrategies } from './validate'
import { completePlan, freeCodes, sem, strat, syntheticProfile } from './testkit'

const profile = syntheticProfile()
const meta = { provider: 'fake', model: 'm', latencyMs: 1 }
const GOAL = 'Fall 2027 인턴십 때문에 한 학기 쉬고 싶어. 졸업은 최대한 안 늦추고, 마지막 두 학기는 Fairfax에서 보내고 싶어.'
const OPTS = { asOf: '2026-12-06', lang: 'ko' as const, sleep: async () => undefined }
const good = (id: string) => completePlan(id, (t) => (t === 'Spring 2030' || t === 'Fall 2029' ? 'Fairfax' : 'Songdo'), 'Fall 2027')

const reviseOf = (strategies: Strategy[]): ApiResult<ReviseResponse> => ({
  ok: true,
  meta,
  data: { understanding: '요청을 반영했어요', strategies, changes: [{ strategyId: strategies[0]?.id ?? 'A', before: 'x', after: 'y' }], recommendation: { strategyId: strategies[0]?.id ?? 'A', why: '' }, nextActions: [], advisorQuestions: [] },
})
function fake(revisions: ApiResult<ReviseResponse>[]) {
  const calls: ReviseRequest[] = []
  const transport: Transport = {
    analyze: async (_r: AnalyzeRequest): Promise<ApiResult<StrategyResponse>> => ({ ok: false, error: 'none', message: 'none' }),
    revise: async (req) => {
      calls.push(req)
      return revisions[Math.min(calls.length - 1, revisions.length - 1)] ?? { ok: false, error: 'none', message: 'none' }
    },
  }
  return { transport, calls }
}

test('a revision is restored from the screen, sends only the target strategy and keeps the goal constraints', async () => {
  const prev = restoreState(profile, GOAL, [good('A')], OPTS)
  expect(prev.constraints.leaveTerms).toEqual(['Fall 2027'])
  const moved = good('A')
  moved.semesters.find((m) => m.term === 'Spring 2028')!.courses.pop() // one course fewer: the plan is short again
  const { transport, calls } = fake([reviseOf([moved])])
  const res = await runRevision(profile, prev, 'Spring 2028 수업을 줄여줘', transport, { ...OPTS, targetId: 'A' })
  expect(calls[0]?.current.map((c) => c.id)).toEqual(['A'])
  expect(res.ok).toBe(true)
  if (!res.ok) return
  expect(res.state.response.strategies.map((s) => s.id)).toEqual(['A'])
  // the plan is complete again whatever the model returned (code fills the slot) and the leave term is intact
  expect(res.state.validation.severe).toEqual([])
  const a = res.state.response.strategies[0]!
  expect(a.semesters.find((m) => m.term === 'Fall 2027')?.kind).toBe('leave')
  expect(res.diffs[0]?.strategyId).toBe('A')
})

test('a revision that breaks the leave term is repaired (one call) before it is shown', async () => {
  const prev = restoreState(profile, GOAL, [good('A')], OPTS)
  const broken = good('A')
  const leave = broken.semesters.find((m) => m.term === 'Fall 2027')!
  leave.kind = 'study'
  leave.campus = 'Songdo'
  leave.courses = [{ code: 'FREE 399', credits: 3, why: '', satisfies: [] }]
  const { transport, calls } = fake([reviseOf([broken]), reviseOf([good('A')])])
  const res = await runRevision(profile, prev, 'Fall 2027에 과목 하나 넣어줘', transport, { ...OPTS, targetId: 'A' })
  expect(res.ok).toBe(true)
  if (!res.ok) return
  expect(calls.length).toBeGreaterThanOrEqual(2)
  expect(calls[1]?.mode).toBe('repair')
  expect(calls[1]?.issues?.join('\n')).toMatch(/Fall 2027/)
  expect(calls.every((c) => c.current.length === 1)).toBe(true)
  expect(res.state.validation.severe).toEqual([])
  expect(res.state.repairRounds).toBeGreaterThanOrEqual(1)
})

test('a single-strategy revision never asks for a second strategy', async () => {
  const prev = restoreState(profile, GOAL, [good('A')], OPTS)
  const short = strat('A', [sem('Spring 2027', 'Songdo', 'study', freeCodes(5)), sem('Fall 2027', 'None', 'leave', [])])
  const { transport, calls } = fake([reviseOf([short]), reviseOf([short])])
  await runRevision(profile, prev, '줄여줘', transport, { ...OPTS, targetId: 'A' })
  for (const c of calls) expect(c.issues?.join('\n') ?? '').not.toMatch(/add ONE new strategy/)
})

test('chat requests add leave terms, ignore negations and override the per-term credit preference', () => {
  const base = { ...emptyConstraints(), perTermCredits: 15 }
  const hints = { asOf: '2026-12-06' }
  expect(constraintsForRequest(base, 'Spring 2028 휴학하고 싶어', hints).leaveTerms).toEqual(['Spring 2028'])
  expect(constraintsForRequest(base, 'Spring 2028 휴학 말고 다니고 싶어', hints).leaveTerms).toEqual([])
  expect(constraintsForRequest(base, 'Fall 2027에 18학점 넣어줘', hints).perTermCredits).toBeUndefined()
  expect(constraintsForRequest(base, 'Fall 2027에 과목 넣어줘', hints).perTermCredits).toBe(15)
})

test('the course diff separates moved, added and removed courses', () => {
  const before = restoreState(profile, GOAL, [good('A')], OPTS)
  const after = good('A')
  const spring = after.semesters.find((m) => m.term === 'Spring 2028')!
  const fall = after.semesters.find((m) => m.term === 'Fall 2028')!
  const first = spring.courses.shift()!
  fall.courses.push(first) // moved
  fall.courses.shift() // removed
  spring.courses.push({ code: 'ECON 306', credits: 3, why: '', satisfies: [] }) // added
  const next = restoreState(profile, GOAL, [after], OPTS)
  const d = courseDiff(diffStrategies(before.validation.strategies, next.validation.strategies)[0]!)
  expect(d.moved).toEqual([{ code: first.code, from: 'Spring 2028', to: 'Fall 2028' }])
  expect(d.added.map((c) => c.code)).toContain('ECON 306')
  expect(d.removed).toHaveLength(1)
})

/* ---------- strategy differences ---------- */

test('plan shape reports summers, peak, average and last-term load from the plan', () => {
  const plan = strat('A', [
    sem('Spring 2027', 'Songdo', 'study', freeCodes(5)),
    sem('Summer 2027', 'Songdo', 'summer', freeCodes(2, false)),
    sem('Fall 2027', 'Songdo', 'study', freeCodes(6, false)),
    sem('Spring 2028', 'Songdo', 'study', freeCodes(3, false)),
  ])
  const sh = shapeOf(plan, 'Spring 2028')
  expect(sh.summers).toBe(1)
  expect(sh.peak).toBe(18)
  expect(sh.avg).toBe(14)
  expect(sh.lastTermCourses).toBe(3)
  expect(sh.upperTilt).toBe('even')
})

test('near-duplicate detection: same term structure is a twin, a summer plan is not', () => {
  const a = good('A')
  const b = good('B')
  expect(nearDuplicate(a, b, 'Spring 2030', 'Spring 2030')).toBe(true)
  expect(nearDuplicate(a, b, 'Spring 2030', 'Fall 2029')).toBe(false)
  const c = good('C')
  c.semesters.splice(1, 0, sem('Summer 2027', 'Songdo', 'summer', freeCodes(3, false)))
  expect(nearDuplicate(a, c, 'Spring 2030', 'Spring 2030')).toBe(false)
})

test('the first risk the other strategy does not repeat is the one a card shows', () => {
  const mine = [{ text: '여름학기 개설 과목이 적을 수 있어요' }, { text: '마지막 학기 부담이 커요' }]
  const other = [{ text: '여름학기 개설 과목이 적을 수 있어요.' }]
  expect(firstUniqueClaim(mine, [other])?.text).toBe('마지막 학기 부담이 커요')
  expect(firstUniqueClaim(mine, [mine])).toBeUndefined()
})

test('two strategies with the same term structure get one differentiation call, and a different plan is accepted', async () => {
  const twinA = good('A')
  const twinB = good('B')
  // B's rewrite: same leave, but a summer term lets it finish with fewer regular terms
  const rewritten = completePlan('B', (t) => (t === 'Spring 2030' || t === 'Fall 2029' ? 'Fairfax' : 'Songdo'), 'Fall 2027')
  rewritten.semesters.splice(1, 0, sem('Summer 2027', 'Songdo', 'summer', freeCodes(3, false)))
  const calls: ReviseRequest[] = []
  const transport: Transport = {
    analyze: async () => ({ ok: true, meta, data: { understanding: 'u', findings: [], strategies: [twinA, twinB], recommendation: { strategyId: 'A', why: '' }, nextActions: [], advisorQuestions: [] } }),
    revise: async (req) => {
      calls.push(req)
      return reviseOf([rewritten])
    },
  }
  const res = await runAnalysis(profile, GOAL, transport, OPTS)
  expect(res.ok).toBe(true)
  expect(calls).toHaveLength(1)
  expect(calls[0]?.issues?.join('\n')).toMatch(/ACTION strategy A has no summer terms/)
  if (!res.ok) return
  const [a, b] = res.state.validation.strategies
  expect(nearDuplicate(a!.strategy, b!.strategy, a!.computed.graduationTerm, b!.computed.graduationTerm)).toBe(false)
})

test('when the differentiation does not help the warning stays and nothing else changes', async () => {
  const transport: Transport = {
    analyze: async () => ({ ok: true, meta, data: { understanding: 'u', findings: [], strategies: [good('A'), good('B')], recommendation: { strategyId: 'A', why: '' }, nextActions: [], advisorQuestions: [] } }),
    revise: async () => reviseOf([good('B')]),
  }
  const res = await runAnalysis(profile, GOAL, transport, OPTS)
  expect(res.ok).toBe(true)
  if (!res.ok) return
  expect(res.state.validation.strategies[1]?.issues.some((i) => i.kind === 'near_duplicate_strategy')).toBe(true)
  expect(res.state.validation.severe).toEqual([])
})
