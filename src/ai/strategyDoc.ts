/**
 * v3 pipeline: the AI writes the whole strategy document from code facts + the student's life context; code verifies
 * every course, credit, prerequisite and graduation requirement in it. Issues go back to the AI once; whatever is still
 * wrong is shown as "확인 필요" next to the plan. Numbers on screen always come from code.
 */
import type { AcademicProfile, RequirementBlock } from '../lib/types.ts'
import { compareTerms, parseTerm } from '../lib/terms.ts'
import { coreCourse, MASON_CORE } from '../plan/masonCore.ts'
import { auditCredits } from '../plan/scheduler.ts'
import { buildAnalyzeRequest } from './context.ts'
import { adviceFacts } from './facts.ts'
import { knownProgramCodes, prereqMapFor, resolveProgram } from './knowledge.ts'
import { lifeLines, type LifeContext } from './life.ts'
import type { ApiResult } from './schema.ts'
import { codePlans, type V2Options } from './pipelineV2.ts'
import type { CandidatePlan, Strategy, StrategyDoc, StrategyRequest } from './schema.ts'
import { validateStrategies, type ComputedPlan } from './validate.ts'

export interface DocTransport {
  strategy(req: StrategyRequest): Promise<ApiResult<StrategyDoc>>
}

export const AI_PLAN_ID = 'ai'
const FREE = /^FREE\s+([1-4])(?:\d\d|xx)$/i

function codesOfBlocks(bs: readonly RequirementBlock[], out: Set<string>): Set<string> {
  for (const b of bs) {
    for (const c of b.courses) out.add(c.code)
    codesOfBlocks(b.children, out)
  }
  return out
}

/** Credits of a course: the audit's number, else the Mason Core list, else 3. FREE slots are 3. */
export function creditsOf(profile: AcademicProfile, code: string): number {
  if (FREE.test(code)) return 3
  const a = auditCredits(profile, code)
  if (a && a !== 3) return a
  return coreCourse(code)?.credits ?? a ?? 3
}

const normCode = (x: string): string => x.trim().toUpperCase().replace(/\s+/g, ' ')

/** The AI's schedule as a Strategy the rest of the app (validator, plan board, print) understands. */
export function docToStrategy(profile: AcademicProfile, doc: StrategyDoc, lang: 'ko' | 'en'): Strategy {
  const ko = lang === 'ko'
  // every open slot gets its own code (FREE 100, FREE 101 ... / FREE 300 ...), as the code planner does
  const next = { low: 100, up: 300 }
  return {
    id: AI_PLAN_ID,
    name: ko ? 'AI 전략' : 'AI strategy',
    thesis: doc.keyLines[0] ?? '',
    pros: [],
    cons: [],
    risks: [],
    graduationTermClaim: doc.schedule.at(-1)?.term ?? '',
    semesters: doc.schedule.map((m) => {
      const kind = m.kind
      const campus = kind === 'leave' || kind === 'intern' ? 'None' : /fairfax/i.test(m.campus) ? 'Fairfax' : /songdo|korea/i.test(m.campus) ? 'Songdo' : 'Other'
      return {
        term: m.term,
        campus,
        kind,
        courses: (kind === 'leave' ? [] : m.courses).map((raw) => {
          const code = normCode(raw)
          const free = FREE.exec(code)
          return free
            ? { code: `FREE ${free[1]! >= '3' ? next.up++ : next.low++}`, credits: 3, why: ko ? (free[1]! >= '3' ? '300번대 이상 자유 선택' : '자유 선택') : free[1]! >= '3' ? 'Upper-level elective' : 'Open elective', satisfies: [], source: 'code-fill' as const }
            : { code, credits: creditsOf(profile, code), why: m.note ?? '', satisfies: [] }
        }),
      }
    }),
  }
}

export interface DocCheck {
  strategy: Strategy
  computed: ComputedPlan | null
  /** Problems the AI must fix (and, if they remain, the student must check). */
  issues: string[]
}

export interface DocCheckContext {
  lang: 'ko' | 'en'
  nextTerm: string
  /** Code-verified plans: courses every one of them includes are required. */
  candidates: readonly Strategy[]
  registered?: readonly string[]
  leaveTerms?: readonly string[]
  /** Extra codes the AI may use (from the facts: waitlist backups etc.). */
  extraCodes?: readonly string[]
  validate?: Parameters<typeof validateStrategies>[2]
}

/** Code verification of the AI document: course codes, credits, prerequisites, loads, leave, 120/45, required courses. */
export function verifyDoc(profile: AcademicProfile, doc: StrategyDoc, ctx: DocCheckContext): DocCheck {
  const strategy = docToStrategy(profile, doc, ctx.lang)
  const issues: string[] = []
  const programId = resolveProgram(profile.student)?.id
  const known = new Set<string>([
    ...knownProgramCodes(programId),
    ...MASON_CORE.map((c) => c.code),
    ...profile.attempts.map((a) => a.code),
    ...codesOfBlocks(profile.requirements, new Set()),
    ...ctx.candidates.flatMap((s) => s.semesters.flatMap((m) => m.courses.map((c) => c.code))),
    ...(ctx.extraCodes ?? []),
  ])
  const passed = new Set(profile.attempts.filter((a) => a.status === 'completed' && a.grade && !/^(F|W|NC|IN)$/i.test(a.grade)).map((a) => a.code))
  const taking = new Set(profile.attempts.filter((a) => a.status === 'in_progress').map((a) => a.code))
  const seen = new Map<string, string>()
  const sems = strategy.semesters

  // order and coverage of terms
  for (let i = 1; i < sems.length; i++) if (compareTerms(sems[i - 1]!.term, sems[i]!.term) >= 0) issues.push(`Terms out of order: ${sems[i - 1]!.term} then ${sems[i]!.term}.`)
  if (sems[0] && compareTerms(sems[0].term, ctx.nextTerm) !== 0) issues.push(`The schedule must start at the next term ${ctx.nextTerm} (it starts at ${sems[0].term}).`)
  for (const t of ctx.leaveTerms ?? []) {
    const m = sems.find((x) => x.term === t)
    if (m && m.kind !== 'leave' && m.kind !== 'intern') issues.push(`${t} is a leave/military term the student set: no classes.`)
  }

  for (const m of sems) {
    const regular = parseTerm(m.term)?.season !== 'Summer'
    for (const c of m.courses) {
      if (c.source === 'code-fill') continue
      if (!known.has(c.code)) issues.push(`${c.code} (${m.term}) is not in the student's requirements, program knowledge or the Mason Core lists: use a listed course or a FREE slot.`)
      if (passed.has(c.code)) issues.push(`${c.code} (${m.term}) is already completed.`)
      if (taking.has(c.code) && !doc.branches.some((b) => b.action.includes(c.code))) issues.push(`${c.code} (${m.term}) is in progress now; schedule it again only as a retake in a grade branch.`)
      const prev = seen.get(c.code)
      if (prev) issues.push(`${c.code} appears twice (${prev} and ${m.term}).`)
      seen.set(c.code, m.term)
    }
    const cr = m.courses.reduce((n, c) => n + c.credits, 0)
    if (m.kind === 'study' && regular && cr > 18) issues.push(`${m.term} has ${cr} credits; the maximum is 18.`)
    const last = sems.filter((x) => x.kind === 'study').at(-1)
    if (m.kind === 'study' && regular && cr > 0 && cr < 12 && m !== last) issues.push(`${m.term} has ${cr} credits: below 12 (full-time) before the final term.`)
  }

  // already registered courses belong to the next term
  const next = sems.find((m) => m.kind === 'study')
  for (const r of ctx.registered ?? []) if (next && !next.courses.some((c) => c.code === r)) issues.push(`${r} is already registered for ${ctx.nextTerm}: keep it in that term.`)

  // courses every code plan includes are required by the program
  if (ctx.candidates.length) {
    const named = (s: Strategy) => new Set(s.semesters.flatMap((m) => m.courses.filter((c) => (!c.source || (c.source === 'core-pick' && !c.alts?.length)) && !/^FREE /.test(c.code)).map((c) => c.code)))
    const [first, ...rest] = ctx.candidates.map(named)
    const required = [...(first ?? [])].filter((c) => rest.every((s) => s.has(c)) && !(ctx.registered ?? []).includes(c))
    const inDoc = new Set(sems.flatMap((m) => m.courses.map((c) => c.code)))
    const missing = required.filter((c) => !inDoc.has(c))
    if (missing.length) issues.push(`Required courses missing from the schedule: ${missing.join(', ')}.`)
  }

  // the engine: prerequisites, 120 / 45, leave and campus rules
  let computed: ComputedPlan | null = null
  try {
    const v = validateStrategies(profile, [strategy], { ...ctx.validate, earliestTerm: ctx.nextTerm, lang: ctx.lang })
    const vs = v.strategies[0]
    if (vs) {
      computed = vs.computed
      for (const i of vs.issues) if (i.severity === 'error' || i.kind === 'prereq') issues.push(i.message)
      if (vs.computed.creditsShortfall > 0) issues.push(`The schedule ends ${vs.computed.creditsShortfall} credits short of 120.`)
      if (vs.computed.upperShortfall > 0) issues.push(`The schedule ends ${vs.computed.upperShortfall} upper-level (300+) credits short of 45.`)
    }
  } catch {
    issues.push('The schedule could not be checked.')
  }
  return { strategy, computed, issues: [...new Set(issues)].slice(0, 20) }
}

export interface DocResult {
  ok: true
  doc: StrategyDoc
  check: DocCheck
  /** True when a repair round ran. */
  repaired: boolean
  provider: string
  model: string
}
export type DocOutcome = DocResult | { ok: false; error: string; message: string }

export interface DocOptions extends V2Options {
  /** Policy id of the plan the student's answers point to (facts are computed for it). */
  plan?: string
  life?: LifeContext
  previous?: StrategyDoc
  question?: string
}

const compact = (c: { strategy: Strategy; metrics: { graduationTerm: string; terms: number; summers: number; maxLoad: number; openCredits: number } }): CandidatePlan => ({
  id: c.strategy.id,
  name: c.strategy.name,
  graduationTerm: c.metrics.graduationTerm,
  terms: c.metrics.terms,
  summers: c.metrics.summers,
  maxLoad: c.metrics.maxLoad,
  openCredits: c.metrics.openCredits,
  semesters: c.strategy.semesters.map((m) => ({ term: m.term, campus: String(m.campus ?? ''), kind: m.kind, credits: m.courses.reduce((n, x) => n + x.credits, 0), courses: m.courses.map((x) => x.code) })),
})

/** Build the request, call the AI, verify, repair once, verify again. */
export async function runStrategyDoc(profile: AcademicProfile, goal: string, transport: DocTransport, opts: DocOptions = {}): Promise<DocOutcome> {
  const lang = opts.lang === 'en' ? 'en' : 'ko'
  const req0 = buildAnalyzeRequest(profile, goal || '-', opts)
  const r = codePlans(profile, goal, opts)
  const facts = (opts.facts?.length ? [...opts.facts] : adviceFacts(profile, goal, opts)).slice(0, 40).map((x) => x.slice(0, 240))
  const base: StrategyRequest = {
    goal: req0.goal,
    lang: req0.lang,
    context: req0.context,
    life: lifeLines(opts.life).slice(0, 12),
    facts,
    candidates: r.candidates.map(compact),
    ...(opts.previous ? { previous: opts.previous } : {}),
    ...(opts.question ? { question: opts.question.slice(0, 1000) } : {}),
  }
  const ctx: DocCheckContext = {
    lang,
    nextTerm: r.nextTerm,
    candidates: r.candidates.map((c) => c.strategy),
    registered: r.constraints.registered,
    leaveTerms: r.constraints.leaveTerms,
    extraCodes: facts.flatMap((f) => [...f.matchAll(/\b([A-Z]{2,4}) (\d{3})\b/g)].map((m) => `${m[1]} ${m[2]}`)),
    validate: { programId: resolveProgram(profile.student)?.id, constraints: r.constraints, prereqs: prereqMapFor(resolveProgram(profile.student)?.id).map },
  }
  opts.onCall?.('analyze')
  const first = await transport.strategy(base)
  if (!first.ok) return { ok: false, error: first.error, message: first.message }
  let doc = first.data
  let check = verifyDoc(profile, doc, ctx)
  let repaired = false
  let meta = first.meta
  if (check.issues.length) {
    opts.onCall?.('repair')
    const fix = await transport.strategy({ ...base, question: undefined, previous: trimDoc(doc), issues: check.issues.slice(0, 20).map((x) => x.slice(0, 240)) })
    if (fix.ok) {
      const again = verifyDoc(profile, fix.data, ctx)
      // keep the repaired document unless it made things worse
      if (again.issues.length <= check.issues.length) {
        doc = { ...fix.data, changes: [...(opts.previous ? (first.data.changes ?? []) : []), ...(fix.data.changes ?? [])] }
        check = again
        meta = fix.meta
      }
      repaired = true
    }
  }
  return { ok: true, doc: cleanDoc(doc, lang), check, repaired, provider: meta.provider, model: meta.model }
}

const TAGS = /\b(?:GRADE BRANCH NOTE|GRADE BRANCH|CHAIN|WAITLIST|UPPER 45|FILLS|CPT RULE|FAIRFAX GATE|PREFERRED PLAN|DATE)\b:?\s*/g

/** Prose the student reads, without the internal fact tags or slot codes (course codes in the schedule stay). */
export function cleanText(x: string, lang: 'ko' | 'en'): string {
  return x
    .replace(TAGS, '')
    .replace(/\bFREE ([1-4])\d\d\b/g, (_, d: string) => (Number(d) >= 3 ? (lang === 'ko' ? '300번대 이상 자유 선택' : 'upper-level free elective') : lang === 'ko' ? '자유 선택' : 'free elective'))
    .replace(/\(\s*\)/g, '')
    .replace(/ {2,}/g, ' ')
    .trim()
}

export function cleanDoc(d: StrategyDoc, lang: 'ko' | 'en'): StrategyDoc {
  const t = (x: string) => cleanText(x, lang)
  return {
    ...d,
    keyLines: d.keyLines.map(t),
    understanding: t(d.understanding),
    priorities: d.priorities.map((p) => ({ title: t(p.title), why: t(p.why) })),
    nextTerm: { ...d.nextTerm, courses: d.nextTerm.courses.map((c) => ({ code: c.code, why: t(c.why) })), alternatives: d.nextTerm.alternatives.map((a) => ({ when: t(a.when), action: t(a.action) })) },
    branches: d.branches.map((a) => ({ when: t(a.when), action: t(a.action) })),
    schedule: d.schedule.map((m) => (m.note ? { ...m, note: t(m.note) } : m)),
    calendar: d.calendar.map((c) => ({ date: c.date, what: t(c.what) })),
    risks: d.risks.map((r) => ({ title: t(r.title), detail: t(r.detail) })),
    advisorQuestions: d.advisorQuestions.map(t),
    ...(d.changes ? { changes: d.changes.map(t) } : {}),
  }
}

/** A previous document cut to the request limits (follow-up / repair rounds). */
export function trimDoc(d: StrategyDoc): StrategyDoc {
  const s = (x: string, n: number) => x.slice(0, n)
  return {
    keyLines: d.keyLines.slice(0, 3).map((x) => s(x, 300)),
    understanding: s(d.understanding, 800),
    priorities: d.priorities.slice(0, 6).map((p) => ({ title: s(p.title, 120), why: s(p.why, 400) })),
    nextTerm: { term: s(d.nextTerm.term, 20), courses: d.nextTerm.courses.slice(0, 10).map((c) => ({ code: s(c.code, 24), why: s(c.why, 240) })), alternatives: d.nextTerm.alternatives.slice(0, 6).map((a) => ({ when: s(a.when, 200), action: s(a.action, 300) })) },
    branches: d.branches.slice(0, 8).map((a) => ({ when: s(a.when, 200), action: s(a.action, 300) })),
    schedule: d.schedule.slice(0, 20).map((m) => ({ term: s(m.term, 20), campus: s(m.campus, 12), kind: m.kind, courses: m.courses.slice(0, 10).map((c) => s(c, 24)), ...(m.note ? { note: s(m.note, 200) } : {}) })),
    calendar: d.calendar.slice(0, 12).map((c) => ({ date: s(c.date, 40), what: s(c.what, 240) })),
    risks: d.risks.slice(0, 8).map((r) => ({ title: s(r.title, 120), detail: s(r.detail, 400) })),
    advisorQuestions: d.advisorQuestions.slice(0, 8).map((x) => s(x, 300)),
    ...(d.changes ? { changes: d.changes.slice(0, 10).map((x) => s(x, 240)) } : {}),
  }
}
