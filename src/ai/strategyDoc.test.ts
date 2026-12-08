import { describe, expect, it } from 'vitest'
import { buildProfile } from '../lib/profile'
import { SAMPLE_AUDIT, SAMPLE_TRANSCRIPT } from '../lib/sampleKorea'
import { codePlans } from './pipelineV2'
import { buildStrategyMessages } from './prompt'
import { lifeLines, prefillLife } from './life'
import type { Strategy, StrategyDoc, StrategyRequest } from './schema'
import { StrategyRequestSchema } from './schema'
import { cleanText, runStrategyDoc, trimDoc, verifyDoc, type DocTransport } from './strategyDoc'

const profile = buildProfile({ transcriptText: SAMPLE_TRANSCRIPT, auditText: SAMPLE_AUDIT })
// synthetic goal (no real registration): military from Fall 2027, last two terms at Fairfax
const goal = 'Fall 2027부터 군복무로 3학기 휴학, 마지막 2학기는 Fairfax. 빨리 졸업하고 싶어요.'
const r = codePlans(profile, goal, { lang: 'ko' })
const std = r.candidates.find((c) => c.policy === 'standard')!.strategy

const toDoc = (s: Strategy): StrategyDoc => ({
  keyLines: ['표준 속도로 가요.', '12/16 성적 확인', '군휴학 신청'],
  understanding: '군복무 3학기 뒤 복학, 마지막 2학기 Fairfax.',
  priorities: [{ title: '입대 전 수학 끝내기', why: 'CHAIN: MATH 203 → CDS 403' }],
  nextTerm: { term: s.semesters[0]!.term, courses: s.semesters[0]!.courses.map((c) => ({ code: c.code, why: '' })), alternatives: [] },
  branches: [{ when: 'MATH 114 C 이상', action: '계획대로' }],
  schedule: s.semesters.map((m) => ({ term: m.term, campus: String(m.campus), kind: m.kind, courses: m.courses.map((c) => (c.source === 'code-fill' ? (Number(/\d+/.exec(c.code)?.[0] ?? 100) >= 300 ? 'FREE 3xx' : 'FREE 1xx') : c.code)) })),
  calendar: [{ date: '2026-12-13', what: "Dean's Merit 마감" }],
  risks: [],
  advisorQuestions: ['복학 학기 확인'],
})
const ctx = { lang: 'ko' as const, nextTerm: r.nextTerm, candidates: r.candidates.map((c) => c.strategy), registered: r.constraints.registered, leaveTerms: r.constraints.leaveTerms }

describe('verifyDoc', () => {
  it('passes a schedule that follows a code-verified plan', () => {
    const v = verifyDoc(profile, toDoc(std), ctx)
    expect(v.issues).toEqual([])
    expect(v.computed?.graduationTerm).toBeTruthy()
  })
  it('catches completed courses, unknown codes, prerequisite order, part-time terms and missing required courses', () => {
    const d = toDoc(std)
    const sched = d.schedule.map((m) => ({ ...m, courses: [...m.courses] }))
    sched[0]!.courses.push('CDS 101') // completed
    sched[0]!.courses.push('ZZZ 999') // unknown
    const i403 = sched.findIndex((m) => m.courses.includes('CDS 403'))
    sched[i403]!.courses = sched[i403]!.courses.filter((c) => c !== 'CDS 403')
    sched[0]!.courses.push('CDS 403') // before CDS 230 / MATH 203 / CDS 303
    const last = sched.filter((m) => m.kind === 'study').at(-1)!
    last.courses = last.courses.filter((c) => c !== 'CDS 492') // required capstone dropped
    const v = verifyDoc(profile, { ...d, schedule: sched }, ctx)
    const all = v.issues.join('\n')
    expect(all).toMatch(/CDS 101.*already completed/)
    expect(all).toMatch(/ZZZ 999.*not in/)
    expect(all).toMatch(/CDS 403/)
    expect(all).toMatch(/Required courses missing.*CDS 492/)
  })
  it('flags a leave term with classes', () => {
    const d = toDoc(std)
    const sched = d.schedule.map((m) => (m.kind === 'leave' ? { ...m, kind: 'study' as const, campus: 'Songdo', courses: ['FREE 1xx'] } : m))
    expect(verifyDoc(profile, { ...d, schedule: sched }, ctx).issues.join('\n')).toMatch(/leave\/military term/)
  })
})

describe('runStrategyDoc', () => {
  it('repairs once with the code issues, then passes', async () => {
    const calls: StrategyRequest[] = []
    const bad = toDoc(std)
    bad.schedule = bad.schedule.map((m, i) => (i === 0 ? { ...m, courses: [...m.courses, 'CDS 101'] } : m))
    const t: DocTransport = {
      async strategy(req) {
        calls.push(req)
        expect(StrategyRequestSchema.safeParse(req).success).toBe(true)
        const data = calls.length === 1 ? bad : { ...toDoc(std), changes: ['CDS 101 뺌'] }
        return { ok: true, data, meta: { provider: 'test', model: 'm', latencyMs: 0 } }
      },
    }
    const out = await runStrategyDoc(profile, goal, t, { lang: 'ko', life: { afterGrad: 'job-us', usIntern: 'yes', budget: 'tight' } })
    expect(out.ok).toBe(true)
    if (!out.ok) return
    expect(calls).toHaveLength(2)
    expect(calls[0]!.life).toContain('US internship (CPT) during the Fairfax terms: wants one')
    expect(calls[0]!.facts.some((f) => f.startsWith('GRADE BRANCH MATH 114'))).toBe(true)
    expect(calls[1]!.issues?.join(' ')).toMatch(/CDS 101/)
    expect(out.repaired).toBe(true)
    expect(out.check.issues).toEqual([])
    expect(out.doc.changes).toContain('CDS 101 뺌')
    // the prompt carries every block, and a follow-up request with the previous document fits the schema
    const m = buildStrategyMessages(calls[0]!)
    expect(m.user).toMatch(/<life_context>[\s\S]*job in the US/)
    expect(m.user).toMatch(/<code_facts>[\s\S]*CHAIN/)
    expect(StrategyRequestSchema.safeParse({ ...calls[0], previous: trimDoc(out.doc), question: 'MATH 114가 C-면?' }).success).toBe(true)
  })
  it('keeps unresolved issues for "확인 필요" when the repair does not fix them', async () => {
    const bad = toDoc(std)
    bad.schedule = bad.schedule.map((m, i) => (i === 0 ? { ...m, courses: [...m.courses, 'CDS 101'] } : m))
    const t: DocTransport = { strategy: async () => ({ ok: true, data: bad, meta: { provider: 'test', model: 'm', latencyMs: 0 } }) }
    const out = await runStrategyDoc(profile, goal, t, { lang: 'ko' })
    expect(out.ok && out.check.issues.length).toBeGreaterThan(0)
  })
})

describe('life context', () => {
  it('turns answers into prompt lines and skips unanswered ones', () => {
    expect(lifeLines({ gpaGoal: 'scholarship', workHours: 20 })).toEqual(["GPA: must stay at 3.5+ (Dean's Merit scholarship)", 'Weekly work/business hours: about 20'])
    expect(lifeLines(undefined)).toEqual([])
    expect(prefillLife({ gpa: 3.73, mkStudent: true })).toEqual({ gpaGoal: 'scholarship' })
  })
})

describe('cleanText', () => {
  it('drops internal fact tags and slot codes from prose', () => {
    expect(cleanText('CHAIN CDS 403 needs CDS 230; take FREE 108 and FREE 310 (GRADE BRANCH MATH 114)', 'ko')).toBe('CDS 403 needs CDS 230; take 자유 선택 and 300번대 이상 자유 선택 (MATH 114)')
    expect(cleanText('WAITLIST 순서대로 CLIM 101', 'ko')).toBe('순서대로 CLIM 101')
  })
})
