import { describe, expect, it } from 'vitest'
import core from '../knowledge/masonCore.json' with { type: 'json' }
import { buildProfile } from '../lib/profile'
import { SAMPLE_AUDIT, SAMPLE_TRANSCRIPT } from '../lib/sampleKorea'
import { prereqMapFor } from './knowledge'
import { codePlans } from './pipelineV2'
import { prereqText } from './prereqs'

const LIT = new Set((core.courses as string[][]).filter((c) => c[3] === 'ULIT').map((c) => c[0]))

describe('ENGH 302 literature prerequisite', () => {
  it('reads "an approved literature course" as any Mason Core literature course, shown short', () => {
    const e = prereqMapFor('cds-bs').map['ENGH 302']
    expect(e).toBeDefined()
    expect(JSON.stringify(e)).toContain('KORE 311')
    expect(prereqText(e!, true)).toMatch(/ENGH 201 · ENGH 202 등 \d+과목 중 하나/)
  })
  it('every plan puts a literature course before ENGH 302 without pulling in an extra one', () => {
    const profile = buildProfile({ transcriptText: SAMPLE_TRANSCRIPT, auditText: SAMPLE_AUDIT })
    const r = codePlans(profile, 'Fall 2027부터 군복무로 3학기 휴학, 마지막 2학기는 Fairfax', { lang: 'ko' })
    for (const c of r.candidates) {
      let lit = false
      for (const m of c.strategy.semesters) {
        if (m.courses.some((x) => x.code === 'ENGH 302')) expect(lit, `${c.policy} ${m.term}`).toBe(true)
        if (m.courses.some((x) => LIT.has(x.code))) lit = true
      }
      const lits = c.strategy.semesters.flatMap((m) => m.courses).filter((x) => LIT.has(x.code) && x.source !== 'core-pick')
      expect(lits.filter((x) => x.why?.includes('선수과목') || /prerequisite/.test(x.why ?? ''))).toEqual([])
    }
  })
})
