import { expect, test } from 'vitest'
import { runAnalysis, type Transport } from './pipeline'
import type { AnalyzeRequest, ApiResult, ReviseRequest, ReviseResponse, Strategy, StrategyResponse } from './schema'
import { completePlan, freeCodes, sem, strat, syntheticProfile } from './testkit'

const profile = syntheticProfile()
const meta = (provider = 'fake') => ({ provider, model: 'm', latencyMs: 1 })
const GOAL = 'Fall 2027 인턴십 때문에 한 학기 쉬고 싶어. 졸업은 최대한 안 늦추고, 마지막 두 학기는 Fairfax에서 보내고 싶어.'
const OPTS = { asOf: '2026-12-06', lang: 'ko' as const, sleep: async () => undefined }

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
const fairfaxTail = (id: string) => {
  const plan = completePlan(id, (t) => (t === 'Spring 2030' || t === 'Fall 2029' ? 'Fairfax' : 'Songdo'), 'Fall 2027')
  // every strategy but A has a lighter last term, so the fixtures are different trade-offs (identical plans are flagged as twins)
  if (id !== 'A') plan.semesters.at(-1)!.courses.splice(2)
  return plan
}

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
  expect(calls[0]?.issues?.join('\n')).not.toMatch(/ACTION add ONE new strategy/) // one strategy per call
  expect(calls[0]?.maxTokens).toBeLessThanOrEqual(4500)
  expect(res.ok && res.state.response.strategies.map((s) => s.id)).toEqual(['A', 'B'])
  expect(res.ok && res.state.validation.severe).toEqual([])
  expect(res.ok && res.state.repairRounds).toBe(1)
})

test('repairs go one strategy per call: A is fixed first, then a new strategy B is requested', async () => {
  const short = strat('A', [sem('Spring 2027', 'Songdo', 'study', freeCodes(5)), sem('Fall 2027', 'Other', 'leave', [])])
  const { transport, calls } = fake(analysisOf([short]), [reviseOf([fairfaxTail('A')]), reviseOf([fairfaxTail('B')])])
  const res = await runAnalysis(profile, GOAL, transport, OPTS)
  expect(calls).toHaveLength(2)
  expect(calls[0]?.current.map((c) => c.id)).toEqual(['A'])
  expect(calls[0]?.request).toMatch(/Return ONLY strategy A, with ONLY the semesters you changed or added/)
  expect(calls[1]?.issues?.join('\n')).toMatch(/ACTION add ONE new strategy, id "B"/)
  expect(res.ok && res.state.response.strategies.map((s) => s.id)).toEqual(['A', 'B'])
  expect(res.ok && res.state.validation.severe).toEqual([])
})

test('a repair may return only the changed terms; the rest of the strategy stays', async () => {
  const bad = completePlan('A', () => 'Songdo', 'Fall 2027')
  bad.semesters.find((m) => m.term === 'Fall 2029')!.campus = 'Songdo'
  bad.semesters.find((m) => m.term === 'Spring 2030')!.campus = 'Songdo'
  const onlyTail = strat('A', [sem('Fall 2029', 'Fairfax', 'study', bad.semesters.find((m) => m.term === 'Fall 2029')!.courses.map((c) => c.code)), sem('Spring 2030', 'Fairfax', 'study', bad.semesters.find((m) => m.term === 'Spring 2030')!.courses.map((c) => c.code))])
  const { transport, calls } = fake(analysisOf([bad, { ...bad, id: 'B' }]), [reviseOf([onlyTail])])
  const res = await runAnalysis(profile, GOAL, transport, OPTS)
  if (!res.ok) throw new Error('expected ok')
  expect(calls[0]?.current[0]?.semesters.length).toBeLessThan(bad.semesters.length) // only the affected terms are sent
  const a = res.state.response.strategies.find((s) => s.id === 'A')!
  expect(a.semesters).toHaveLength(bad.semesters.length)
  expect(a.semesters.filter((m) => m.campus === 'Fairfax').map((m) => m.term)).toEqual(['Fall 2029', 'Spring 2030'])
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
  expect(res.ok && res.state.repaired).toBe(false)
  // the worse answer is dropped; code completes the original plan instead
  expect(res.ok && res.state.response.strategies[0]?.semesters.find((m) => m.term === 'Spring 2027')?.courses).toHaveLength(5)
  expect(res.ok && res.state.validation.severe).toEqual([])
})

test('a provider throttle stops the repair loop at once', async () => {
  const short = strat('A', [sem('Spring 2027', 'Songdo', 'study', freeCodes(5)), sem('Fall 2027', 'None', 'leave', [])])
  const { transport, calls } = fake(analysisOf([short, fairfaxTail('B')]), [{ ok: false, error: 'quota', message: 'http_429', retryAfterSeconds: 90 }])
  const res = await runAnalysis(profile, GOAL, transport, OPTS)
  expect(calls).toHaveLength(1) // a wait over 30 s: no more repair calls
  // no repair succeeded, yet the plan is complete: code filled what the AI left out and said so
  expect(res.ok && res.state.validation.severe).toEqual([])
  expect(res.ok && res.state.response.strategies).toHaveLength(2)
  expect(res.ok && res.state.response.strategies[0]?.risks.at(-1)?.text).toMatch(/^코드가 \d+학점을 채웠어요/)
  expect(res.ok && res.state.verification.completion[0]?.addedCredits).toBeGreaterThan(0)
})

test('a throttle without Retry-After gets one short pause and one retry, then repair stops', async () => {
  const short = strat('A', [sem('Spring 2027', 'Songdo', 'study', freeCodes(5)), sem('Fall 2027', 'None', 'leave', [])])
  const pauses: number[] = []
  const { transport, calls } = fake(analysisOf([short, fairfaxTail('B')]), [{ ok: false, error: 'quota', message: 'http_429' }])
  const res = await runAnalysis(profile, GOAL, transport, { ...OPTS, sleep: async (ms) => void pauses.push(ms) })
  expect(calls).toHaveLength(2)
  expect(pauses).toEqual([2500])
  expect(res.ok && res.state.validation.severe).toEqual([]) // the plan is completed by code anyway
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
  expect(calls[0]?.issues).toEqual(['[A] ACTION set campus "Fairfax" on: Fall 2028.'])
  expect(res.ok && res.state.constraints.fairfaxTerms).toEqual(['Fall 2028'])
})

/* ---------- military leave, language, last-term sanity ---------- */

const MIL_GOAL = '내년 1학기 후 군 입대 예정이에요. 졸업은 최대한 안 늦추고 싶어요.'
/** Spring 2027 study, the given leave terms, then study terms until 120/45 are reached. */
function militaryPlan(id: string, leaves: string[], extra: Partial<Strategy> = {}): Strategy {
  const terms = ['Spring 2027', 'Fall 2027', 'Spring 2028', 'Fall 2028', 'Spring 2029', 'Fall 2029', 'Spring 2030', 'Fall 2030', 'Spring 2031']
  freeCodes(0)
  const sems = terms.map((t) => (leaves.includes(t) ? sem(t, 'None', 'leave', []) : sem(t, 'Songdo', 'study', freeCodes(5, false))))
  return { ...strat(id, sems), ...extra }
}

test('military leave without a length: 3 leave terms are enforced by code, repaired, and disclosed as an assumption', async () => {
  const three = ['Fall 2027', 'Spring 2028', 'Fall 2028']
  const oneLeave = militaryPlan('A', ['Fall 2027'])
  const { transport, calls } = fake(analysisOf([oneLeave, { ...militaryPlan('B', ['Fall 2027']) }]), [reviseOf([militaryPlan('A', three), militaryPlan('B', three)])])
  const res = await runAnalysis(profile, MIL_GOAL, transport, OPTS)
  if (!res.ok) throw new Error('expected ok')
  expect(res.state.constraints.leaveTerms).toEqual(three)
  expect(res.state.constraints.military).toEqual({ terms: 3, assumed: true, start: 'Fall 2027' })
  expect(calls[0]?.issues?.join('\n')).toMatch(/Spring 2028 must be a leave term/)
  expect(res.state.validation.severe).toEqual([])
  for (const s of res.state.response.strategies) {
    expect(s.semesters.filter((m) => m.kind === 'leave').map((m) => m.term)).toEqual(three)
    expect(s.risks[0]).toMatchObject({ basis: 'assumption' })
    expect(s.risks[0]?.text).toMatch(/3학기로 가정/)
  }
  expect(res.state.response.findings[0]).toMatchObject({ basis: 'assumption', title: '군 복무 기간을 3학기로 가정했어요' })
  expect(res.state.response.advisorQuestions[0]).toMatch(/실제 복무 기간과 복학 학기/)
})

test('the military context line reaches the model in the first request', async () => {
  let seen = ''
  const transport: Transport = { analyze: async (req) => ((seen = req.context.notes.join('\n')), analysisOf([fairfaxTail('A'), fairfaxTail('B')])), revise: async () => ({ ok: false, error: 'none', message: 'none' }) }
  await runAnalysis(profile, MIL_GOAL, transport, { ...OPTS, repair: false })
  expect(seen).toMatch(/MILITARY LEAVE \(code\): 3 consecutive leave terms: Fall 2027, Spring 2028, Fall 2028\. Length ASSUMED/)
})

test('a stated service length is used and nothing is called an assumption', async () => {
  const two = ['Fall 2027', 'Spring 2028']
  const { transport } = fake(analysisOf([militaryPlan('A', two), militaryPlan('B', two)]), [])
  const res = await runAnalysis(profile, '2027년 가을에 입대하고 두 학기 동안 휴학해요.', transport, OPTS)
  if (!res.ok) throw new Error('expected ok')
  expect(res.state.constraints.leaveTerms).toEqual(two)
  expect(res.state.constraints.military?.assumed).toBe(false)
  expect(res.state.validation.severe).toEqual([])
  expect(res.state.response.findings.some((f) => f.basis === 'assumption')).toBe(false)
  expect(res.state.response.advisorQuestions).toEqual([])
})

const english = (id: string): Strategy => ({ ...fairfaxTail(id), name: 'Fast Track', thesis: 'Graduate as early as possible', pros: [{ text: 'Finishes early', basis: 'estimate' }], cons: [{ text: '졸업이 느려질 수 있어요', basis: 'estimate' }], risks: [{ text: 'Heavy load every term', basis: 'estimate' }] })

test('English strategy text for a Korean goal is translated once and the plan is not touched', async () => {
  const a = english('A')
  const b = english('B')
  const korean = (s: Strategy): Strategy => ({ ...s, name: '빠른 졸업형', thesis: '최대한 일찍 졸업해요', pros: [{ text: '일찍 끝나요', basis: 'estimate' }], risks: [{ text: '매 학기 부담이 커요', basis: 'estimate' }], semesters: [] })
  const { transport, calls } = fake(analysisOf([a, b]), [reviseOf([korean(a), korean(b)])])
  const res = await runAnalysis(profile, GOAL, transport, OPTS)
  if (!res.ok) throw new Error('expected ok')
  expect(calls).toHaveLength(1)
  expect(calls[0]?.issues?.join('\n')).toMatch(/in Korean/)
  expect(res.state.verification.translated).toBe(true)
  expect(res.state.verification.languageFallback).toEqual([])
  expect(res.state.response.strategies.map((s) => s.name)).toEqual(['빠른 졸업형', '빠른 졸업형'])
  expect(res.state.response.strategies[0]?.semesters).toEqual(fairfaxTail('A').semesters)
})

test('if the translation fails, strategies are relabelled in Korean from the plan', async () => {
  const { transport } = fake(analysisOf([english('A'), english('B')]), [{ ok: false, error: 'ai_unavailable', message: 'x' }])
  const res = await runAnalysis(profile, GOAL, transport, OPTS)
  if (!res.ok) throw new Error('expected ok')
  const s = res.state.response.strategies[0]!
  expect(s.name).toBe('전략 A')
  expect(s.thesis).toMatch(/졸업 목표 · 정규 \d+학기 · 휴학 1학기/)
  expect(s.pros).toEqual([])
  expect(s.cons.map((c) => c.text)).toEqual(['졸업이 느려질 수 있어요'])
  expect(s.risks.at(-1)?.text).toMatch(/영어로 쓴 장단점·위험 설명/)
  expect(res.state.verification.languageFallback).toEqual(['A', 'B'])
  expect(res.state.validation.severe).toEqual([])
})

test('no translation call when the goal is English or the text is already Korean', async () => {
  const en = fake(analysisOf([english('A'), english('B')]), [])
  await runAnalysis(profile, 'I want to graduate on time and spend my last two semesters at Fairfax. Take Fall 2027 off.', en.transport, { ...OPTS, lang: 'en' })
  expect(en.calls).toHaveLength(0)
  const ko = fake(analysisOf([fairfaxTail('A'), fairfaxTail('B')]), [])
  await runAnalysis(profile, GOAL, ko.transport, OPTS)
  expect(ko.calls).toHaveLength(0)
})

test('a provider throttle during repair skips the translation call and still relabels', async () => {
  const short = strat('A', [sem('Spring 2027', 'Songdo', 'study', freeCodes(5)), sem('Fall 2027', 'None', 'leave', [])], { name: 'Slow And Safe' })
  const { transport, calls } = fake(analysisOf([short, english('B')]), [{ ok: false, error: 'quota', message: 'http_429', retryAfterSeconds: 90 }])
  const res = await runAnalysis(profile, GOAL, transport, OPTS)
  expect(calls).toHaveLength(1)
  expect(res.ok && res.state.response.strategies.map((s) => s.name)).toEqual(['전략 A', '전략 B'])
})

test('the repair request for a flawed strategy also asks for Korean text', async () => {
  const short = { ...strat('A', [sem('Spring 2027', 'Songdo', 'study', freeCodes(5)), sem('Fall 2027', 'None', 'leave', [])]), name: 'Slow And Safe' }
  const { transport, calls } = fake(analysisOf([short, fairfaxTail('B')]), [reviseOf([fairfaxTail('A')])])
  await runAnalysis(profile, GOAL, transport, OPTS)
  expect(calls[0]?.issues?.join('\n')).toMatch(/\[A\] ACTION also write name, thesis, pros, cons and risks in Korean/)
})

test('AI findings that contradict the transcript are dropped before they reach the app', async () => {
  const findings = [
    { kind: 'risk' as const, title: 'ECON 306 선행조건 미이수', detail: 'ECON 306 선행 과목이 부족해요.', basis: 'official' as const, severity: 'high' as const },
    { kind: 'risk' as const, title: '학점 규정', detail: '12학점 이상이어야 해요.', basis: 'official' as const, severity: 'low' as const },
  ]
  const { transport } = fake(analysisOf([fairfaxTail('A'), fairfaxTail('B')], { findings }), [])
  const res = await runAnalysis(profile, GOAL, transport, OPTS)
  if (!res.ok) throw new Error('expected ok')
  expect(res.state.response.findings.map((f) => [f.title, f.basis])).toEqual([['학점 규정', 'confirm']])
  expect(res.state.verification.dropped.map((d) => d.reason)).toEqual(['prereq_already_met'])
  expect(res.state.verification.downgraded).toBe(1)
})

test('a pile-up in the last term is a non-severe risk note', async () => {
  const heavy = fairfaxTail('A')
  const last = heavy.semesters.at(-1)!
  last.courses = [...freeCodes(7, false).map((c) => ({ code: c, credits: 2, why: '', satisfies: [] }))]
  const { transport } = fake(analysisOf([heavy, fairfaxTail('B')]), [])
  const res = await runAnalysis(profile, GOAL, transport, OPTS)
  if (!res.ok) throw new Error('expected ok')
  expect(res.state.validation.severe).toEqual([])
  expect(res.state.response.strategies[0]?.risks.at(-1)?.text).toMatch(/Spring 2030은 마지막 두 학기 중 하나인데 7과목/)
  expect(res.state.response.strategies[1]?.risks).toEqual([])
})

test('military "after next spring": next term keeps its courses and nothing about next term is guessed', async () => {
  const goal = '다음 학기에 어떤 과목을 듣는 게 좋을까? 내년 1학기를 마치고 군대에 가려고 해요.'
  const three = ['Fall 2027', 'Spring 2028', 'Fall 2028']
  // the model echoes a misreading of the goal (leave already in Spring 2027); code does not adopt it
  const lighter = militaryPlan('B', three) // a lighter last term makes B a different trade-off (identical plans are flagged as twins)
  lighter.semesters.at(-1)!.courses.splice(2)
  const echoed = analysisOf([militaryPlan('A', three), lighter], { constraints: { leaveTerms: ['Spring 2027', 'Fall 2027'] } })
  const { transport, calls } = fake(echoed, [])
  const res = await runAnalysis(profile, goal, transport, OPTS)
  if (!res.ok) throw new Error('expected ok')
  expect(res.state.constraints.leaveTerms).toEqual(three)
  expect(calls).toHaveLength(0)
  expect(res.state.response.strategies[1]?.semesters[0]).toMatchObject({ term: 'Spring 2027', kind: 'study' })
  expect(res.state.response.findings.some((f) => f.title.includes('다음 학기'))).toBe(false)
})

test('when the leave does cover the very next term, that is disclosed as an assumption with an advisor question', async () => {
  const three = ['Spring 2027', 'Fall 2027', 'Spring 2028']
  const { transport } = fake(analysisOf([militaryPlan('A', three), militaryPlan('B', three)]), [])
  const res = await runAnalysis(profile, '다음 학기부터 군 휴학할 거예요. 복무 기간은 세 학기 동안이에요.', transport, OPTS)
  if (!res.ok) throw new Error('expected ok')
  expect(res.state.constraints.leaveTerms).toEqual(three)
  expect(res.state.response.findings[0]).toMatchObject({ basis: 'assumption', title: '다음 학기(Spring 2027)를 휴학으로 계획했어요' })
  expect(res.state.response.advisorQuestions[0]).toMatch(/Spring 2027부터인가요, 아니면 Spring 2027을 마친 뒤인가요/)
  expect(res.state.response.strategies[0]?.risks[0]).toMatchObject({ basis: 'assumption' })
})
