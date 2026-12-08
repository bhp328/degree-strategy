import { describe, expect, it } from 'vitest'
import { buildProfile } from '../lib/profile'
import { SAMPLE_AUDIT, SAMPLE_GOAL_EXTRA, SAMPLE_TRANSCRIPT } from '../lib/sampleKorea'
import { adviceFacts } from './facts'
import { buildAdviseMessages } from './prompt'
import { buildAnalyzeRequest } from './context'
import { AdviseRequestSchema } from './schema'

const profile = buildProfile({ transcriptText: SAMPLE_TRANSCRIPT, auditText: SAMPLE_AUDIT })
const goal = `Fall 2027부터 군복무로 3학기 휴학, 마지막 2학기는 Fairfax. ${SAMPLE_GOAL_EXTRA.ko}`

describe('adviceFacts', () => {
  const facts = adviceFacts(profile, goal, { lang: 'ko' }, '2026-12-08')
  it('hands the AI grade branches, chains, upper-45, waitlist backups and dates', () => {
    const all = facts.join('\n')
    expect(all).toMatch(/^GRADE BRANCH MATH 114 .*C: GPA \d\.\d\d/m)
    expect(all).toMatch(/^CHAIN CDS 403 .*CDS 230/m)
    expect(all).toMatch(/^UPPER 45 \(.+\): reached in (Spring|Fall) 20\d\d/m)
    expect(all).toMatch(/^WAITLIST COS 301 .*backups in order \w+ \d{3}/m)
    expect(all).toMatch(/^DATE 2026-12-13: Dean's Merit/m)
    expect(all).toMatch(/^DATE 2027-03-01: .*COS 301/m)
    expect(facts.length).toBeLessThanOrEqual(40)
    for (const f of facts) expect(f.length).toBeLessThanOrEqual(240)
  })
  it("follows the student's preferred plan (not always the first)", () => {
    const light = adviceFacts(profile, goal, { lang: 'ko', plan: 'light' }, '2026-12-08')
    const chains = light.filter((x) => x.startsWith('CHAIN '))
    expect(chains.length).toBeGreaterThan(0)
    const first = facts.find((x) => x.startsWith('CHAIN '))!.match(/, (.+?)\) <-/)![1]
    for (const c of chains) expect(c).not.toContain(`, ${first})`)
  })
  it('adds the Fairfax gate, CPT rule, scholarship and what each course fills', () => {
    const f = adviceFacts(profile, goal, { lang: 'ko', plan: 'standard', life: { usIntern: 'yes' } }, '2026-12-08').join('\n')
    expect(f).toMatch(/^PREFERRED PLAN .*"표준 속도"/m)
    expect(f).toMatch(/^FAIRFAX GATE .*semesters 1-5/m)
    expect(f).toMatch(/^CPT RULE .*2 regular Fairfax terms.*no CPT during study/m)
    expect(f).toMatch(/^SCHOLARSHIP Dean's Merit .*2026-12-13/m)
    expect(f).toMatch(/^FILLS .*CDS 230=Core Required Courses/m)
    expect(adviceFacts(profile, goal, { lang: 'ko' }, '2026-12-08').some((x) => x.startsWith('CPT RULE'))).toBe(false)
  })
  it('fits the advise request and appears in the prompt', () => {
    const req = buildAnalyzeRequest(profile, goal, { asOf: '2026-12-08', lang: 'ko' })
    const body = { goal: req.goal, lang: req.lang, context: req.context, candidates: [{ id: 'standard', name: '표준 속도', graduationTerm: 'Spring 2031', terms: 6, summers: 0, maxLoad: 16, openCredits: 0, semesters: [] }], facts }
    expect(AdviseRequestSchema.safeParse(body).success).toBe(true)
    expect(buildAdviseMessages(body).user).toMatch(/<code_facts>[\s\S]*GRADE BRANCH MATH 114/)
  })
})
