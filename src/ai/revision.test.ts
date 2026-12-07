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

/* ---------- T25: deterministic validation & registered-course protection ---------- */

test('restoreState preserves registered and noFairfax constraints even when omitted from goal text', () => {
  const restored = restoreState(profile, '계획 수정해줘', [good('A')], {
    ...OPTS,
    constraints: { leaveTerms: ['Fall 2027'], fairfaxTerms: [], noFairfax: true, registered: ['ECON 311', 'ECON 330'] },
  })
  expect(restored.constraints.noFairfax).toBe(true)
  expect(restored.constraints.lastN).toBeUndefined()
  expect(restored.constraints.registered).toEqual(['ECON 311', 'ECON 330'])
})

test('T25: AI chat revision never silently drops already-registered courses when removal was not requested', async () => {
  const base = good('A')
  base.semesters[0]!.courses[0] = { code: 'ECON 345', credits: 3, why: '이미 등록한 과목', satisfies: [] }
  base.semesters[0]!.courses[1] = { code: 'ECON 330', credits: 3, why: '이미 등록한 과목', satisfies: [] }
  const prev = restoreState(profile, GOAL, [base], {
    ...OPTS,
    constraints: { leaveTerms: ['Fall 2027'], fairfaxTerms: [], lastN: { n: 2, campus: 'Fairfax' }, registered: ['ECON 345', 'ECON 330'] },
  })

  // AI tries to silently drop ECON 345 from Spring 2027 while fulfilling an unrelated request
  const aiDropped = good('A')
  aiDropped.semesters[0]!.courses = [
    { code: 'ECON 330', credits: 3, why: '이미 등록한 과목', satisfies: [] },
    ...freeCodes(4).slice(0, 4).map((c) => ({ code: c, credits: 3, why: '', satisfies: [] })),
  ]
  const { transport } = fake([reviseOf([aiDropped])])
  const res = await runRevision(profile, prev, 'Spring 2028 학점을 조금 조정해줘', transport, { ...OPTS, targetId: 'A' })
  expect(res.ok).toBe(true)
  if (!res.ok) return

  const a = res.state.response.strategies[0]!
  const spring27 = a.semesters.find((m) => m.term === 'Spring 2027')!
  expect(spring27.courses.map((c) => c.code)).toContain('ECON 345')
  expect(spring27.courses.map((c) => c.code)).toContain('ECON 330')
  expect(res.diffs[0]?.removed).not.toContain('ECON 345 @ Spring 2027')
  expect(res.state.validation.strategies[0]?.issues.some((i) => i.kind === 'registered_course_preserved' && i.code === 'ECON 345')).toBe(true)
  expect(a.risks.some((r) => r.text.includes('ECON 345') && r.basis === 'confirm')).toBe(true)
  expect(res.state.validation.severe).toEqual([])
})

test('T25: AI chat revision allows dropping a registered course when the user explicitly requests removing or replacing it', async () => {
  const base = good('A')
  base.semesters[0]!.courses[0] = { code: 'ECON 345', credits: 3, why: '이미 등록한 과목', satisfies: [] }
  base.semesters[0]!.courses[1] = { code: 'ECON 330', credits: 3, why: '이미 등록한 과목', satisfies: [] }
  const prev = restoreState(profile, GOAL, [base], {
    ...OPTS,
    constraints: { leaveTerms: ['Fall 2027'], fairfaxTerms: [], lastN: { n: 2, campus: 'Fairfax' }, registered: ['ECON 345', 'ECON 330'] },
  })

  const aiReplaced = good('A')
  aiReplaced.semesters[0]!.courses[0] = { code: 'ECON 395', credits: 3, why: 'replacement', satisfies: [] }
  aiReplaced.semesters[0]!.courses[1] = { code: 'ECON 330', credits: 3, why: '이미 등록한 과목', satisfies: [] }
  const { transport } = fake([reviseOf([aiReplaced])])
  const res = await runRevision(profile, prev, 'ECON 345 빼고 ECON 395 넣어줘', transport, { ...OPTS, targetId: 'A' })
  expect(res.ok).toBe(true)
  if (!res.ok) return

  const a = res.state.response.strategies[0]!
  expect(a.semesters.flatMap((m) => m.courses.map((c) => c.code))).not.toContain('ECON 345')
  expect(a.semesters[0]!.courses.map((c) => c.code)).toContain('ECON 330')
  expect(res.diffs[0]?.removed).toContain('ECON 345 @ Spring 2027')
  expect(res.state.constraints.registered).toEqual(['ECON 330'])
  expect(res.state.validation.severe).toEqual([])
})

test('AI chat revision enforces 120/45 totals, no duplicate passed courses, Fairfax campus rule, and prereq minGrade', async () => {
  const prev = restoreState(profile, GOAL, [good('A')], OPTS)
  // AI returns a broken revision: drops Fall 2029 Fairfax campus, schedules already-passed ECON 104, and drops upper credits
  const broken = good('A')
  broken.semesters[0]!.courses[0] = { code: 'ECON 104', credits: 3, why: '', satisfies: [] } // already passed B+
  broken.semesters.find((m) => m.term === 'Fall 2029')!.campus = 'Songdo'
  broken.semesters.pop() // short of 120/45

  const { transport } = fake([reviseOf([broken])])
  // Even with repair disabled, deterministic completion + validation enforce all invariants
  const res = await runRevision(profile, prev, '조정해줘', transport, { ...OPTS, targetId: 'A', repair: false })
  expect(res.ok).toBe(true)
  if (!res.ok) return

  const v = res.state.validation.strategies[0]!
  expect(v.computed.projectedTotalCredits).toBeGreaterThanOrEqual(120)
  expect(v.computed.projectedUpperCredits).toBeGreaterThanOrEqual(45)
  expect(v.strategy.semesters.flatMap((m) => m.courses.map((c) => c.code))).not.toContain('ECON 104')
  expect(v.strategy.semesters.find((m) => m.term === 'Fall 2029')?.campus).toBe('Fairfax')
  expect(v.strategy.semesters.find((m) => m.term === 'Spring 2030')?.campus).toBe('Fairfax')
  expect(res.state.validation.severe).toEqual([])

  // Verify prereq minGrade violation is surfaced as a severe validation issue when repair doesn't fix it
  const prereqBad = good('A')
  // CDS 403 requires CDS 230 (min C), MATH 203 (min C), CDS 303 (min C) -> not met in synthetic profile
  prereqBad.semesters[0]!.courses[0] = { code: 'CDS 403', credits: 3, why: '', satisfies: [] }
  const prevCds = restoreState({ ...profile, student: { ...profile.student, program: ['BS Computational&Data Sciences'], majors: ['Computational & Data Sciences'] } }, GOAL, [good('A')], OPTS)
  const { transport: t2 } = fake([reviseOf([prereqBad])])
  const res2 = await runRevision({ ...profile, student: { ...profile.student, program: ['BS Computational&Data Sciences'], majors: ['Computational & Data Sciences'] } }, prevCds, 'CDS 403 바로 넣어줘', t2, { ...OPTS, targetId: 'A', repair: false })
  expect(res2.ok).toBe(true)
  if (!res2.ok) return
  expect(res2.state.validation.strategies[0]?.issues.some((i) => i.kind === 'prereq' && i.code === 'CDS 403' && i.severity === 'error')).toBe(true)
  expect(res2.state.validation.severe.some((s) => s.includes('CDS 403'))).toBe(true)
})
