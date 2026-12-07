import { expect, test } from 'vitest'
import { CONTEXT_TOKEN_BUDGET, buildAnalyzeRequest, estimateTokens, renderContext } from './context'
import { ADVISE_SYSTEM_PROMPT, REVISE_SYSTEM_PROMPT, SYSTEM_PROMPT, buildAdviseMessages, buildAnalyzeMessages, buildReviseMessages } from './prompt'
import { buildRepairRequest } from './repair'
import { parseGoalConstraints } from './constraints'
import { completePlan, strat, sem, freeCodes, syntheticProfile } from './testkit'
import { validateStrategies, toCompact } from './validate'

const profile = syntheticProfile()
const goal = 'Fall 2027 인턴십 때문에 한 학기 쉬고 싶어. 졸업은 최대한 안 늦추고, 마지막 두 학기는 Fairfax에서 보내고 싶어.'

test('prompts stay inside the token budget', () => {
  const req = buildAnalyzeRequest(profile, goal, { asOf: '2026-12-06', lang: 'ko' })
  expect(estimateTokens(renderContext(req.context))).toBeLessThanOrEqual(CONTEXT_TOKEN_BUDGET)
  const m = buildAnalyzeMessages(req)
  expect(estimateTokens(m.system)).toBeLessThanOrEqual(2500)
  expect(estimateTokens(REVISE_SYSTEM_PROMPT)).toBeLessThanOrEqual(2600)
  expect(estimateTokens(m.system) + estimateTokens(m.user)).toBeLessThanOrEqual(5300)
})

test('the context states the plan length computed by code', () => {
  const req = buildAnalyzeRequest(profile, goal, { asOf: '2026-12-06', lang: 'ko' })
  expect(renderContext(req.context)).toMatch(/PLAN LENGTH \(computed by code\): 78 cr still needed = 6 regular terms at 15 cr, ending Fall 2029 \(Spring 2029 at the 18 cr maximum\)/)
})

test('the system prompt demands 2-3 strategies, concrete codes, campus None for leave and echoed constraints', () => {
  expect(SYSTEM_PROMPT).toMatch(/return 2 or 3 \(never 1\)/)
  expect(SYSTEM_PROMPT).toMatch(/concrete code/)
  expect(SYSTEM_PROMPT).toMatch(/leave and intern terms use "None"/)
  expect(SYSTEM_PROMPT).toMatch(/lastNTermsCampus/)
  expect(REVISE_SYSTEM_PROMPT).toMatch(/ACTION are exact instructions/)
})

test('a prescriptive repair request reaches the model inside the revise prompt', () => {
  const req = buildAnalyzeRequest(profile, goal, { asOf: '2026-12-06', lang: 'ko' })
  const c = parseGoalConstraints(goal)
  const short = strat('A', [sem('Spring 2027', 'Songdo', 'study', freeCodes(5))])
  const report = validateStrategies(profile, [short, completePlan('B')], { constraints: c })
  const rr = buildRepairRequest(profile, report, c)!
  const m = buildReviseMessages({ goal: req.goal, lang: req.lang, context: req.context, current: report.strategies.map(toCompact).slice(0, 1), request: rr.request, mode: 'repair', issues: rr.issues })
  expect(m.user).toMatch(/ACTION append exactly these terms after Spring 2027/)
})

test('the system prompt covers military length, trust rules, citations and Korean prose', () => {
  expect(SYSTEM_PROMPT).toMatch(/Military service: if the goal gives no length, plan 3 consecutive leave terms/)
  expect(SYSTEM_PROMPT).toMatch(/Never claim a prerequisite is unmet for a course listed under COMPLETED or IN PROGRESS/)
  expect(SYSTEM_PROMPT).toMatch(/"ruleId"/)
  expect(SYSTEM_PROMPT).toMatch(/strategy "name".*Korean/)
  expect(REVISE_SYSTEM_PROMPT).toMatch(/strategy "name".*Korean/)
})

test('the system prompt requires strategies that differ in term structure, and the differentiation request is computed from the other plan', () => {
  expect(SYSTEM_PROMPT).toMatch(/differ in term structure/)
  expect(SYSTEM_PROMPT).toMatch(/Same terms, summers and credits per term is one strategy/)
  expect(estimateTokens(SYSTEM_PROMPT)).toBeLessThanOrEqual(2500)
})

test('ADVISE_SYSTEM_PROMPT covers grounded reasoning, trade-offs, uncertainties, and fits token budget', () => {
  expect(estimateTokens(ADVISE_SYSTEM_PROMPT)).toBeLessThanOrEqual(2000)
  const req = buildAnalyzeRequest(profile, goal, { asOf: '2026-12-06', lang: 'ko' })
  const m = buildAdviseMessages({
    goal: req.goal,
    lang: req.lang,
    context: req.context,
    candidates: [{ id: 'standard', name: '표준 속도', graduationTerm: 'Fall 2029', terms: 6, summers: 0, maxLoad: 15, openCredits: 30, semesters: [] }],
  })
  expect(estimateTokens(m.system) + estimateTokens(m.user)).toBeLessThanOrEqual(5300)

  // Why this plan & these courses (GPA, prerequisites, registered courses, goals)
  expect(ADVISE_SYSTEM_PROMPT).toMatch(/GPA/i)
  expect(ADVISE_SYSTEM_PROMPT).toMatch(/prerequisites/i)
  expect(ADVISE_SYSTEM_PROMPT).toMatch(/registered courses/i)
  // Trade-offs & opportunity cost (graduation shift, Songdo >16 vs Fairfax >15, summer, 3rd+ Fairfax, GPA/workload risk)
  expect(ADVISE_SYSTEM_PROMPT).toMatch(/opportunity cost/i)
  expect(ADVISE_SYSTEM_PROMPT).toMatch(/graduation term shift/i)
  expect(ADVISE_SYSTEM_PROMPT).toMatch(/17-18 cr/)
  expect(ADVISE_SYSTEM_PROMPT).toMatch(/Songdo >16 cr/i)
  expect(ADVISE_SYSTEM_PROMPT).toMatch(/Fairfax >15 cr/i)
  expect(ADVISE_SYSTEM_PROMPT).toMatch(/summer/i)
  expect(ADVISE_SYSTEM_PROMPT).toMatch(/3rd\+ regular Fairfax/i)
  expect(ADVISE_SYSTEM_PROMPT).toMatch(/GPA\/workload risk/i)
  // Explicit uncertainties & waitlist/backup actions
  expect(ADVISE_SYSTEM_PROMPT).toMatch(/unconfirmed/i)
  expect(ADVISE_SYSTEM_PROMPT).toMatch(/in-progress.*conditional/i)
  expect(ADVISE_SYSTEM_PROMPT).toMatch(/waitlisted courses are NOT enrolled/i)
  expect(ADVISE_SYSTEM_PROMPT).toMatch(/waitlist/i)
  expect(ADVISE_SYSTEM_PROMPT).toMatch(/backup/i)
})
