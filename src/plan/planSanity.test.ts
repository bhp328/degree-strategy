import { describe, expect, test } from 'vitest'
import { codePlans } from '../ai/pipelineV2.ts'
import { syntheticProfile } from '../ai/testkit.ts'
import { toConstraints, toGoalText, toTermCaps, type QuickAnswers } from '../app/quick.ts'
import { computeStanding } from '../lib/engine.ts'
import { buildProfile } from '../lib/profile.ts'
import { SAMPLE_AUDIT, SAMPLE_TRANSCRIPT } from '../lib/sampleKorea.ts'
import { compareTerms, parseTerm } from '../lib/terms.ts'
import type { AcademicProfile } from '../lib/types.ts'
import { costSignalsOf } from './costAndBackup.ts'

/**
 * "Would a student or an advisor find this plan obviously wrong?" Every plan for several synthetic students and every
 * combination of the quick answers is checked the way a human counselor would read it, term by term.
 */
const sample = buildProfile({ transcriptText: SAMPLE_TRANSCRIPT, auditText: SAMPLE_AUDIT })
const soph: AcademicProfile = { ...sample, attempts: sample.attempts.map((a) => (a.status === 'in_progress' ? { ...a, status: 'completed', grade: 'B' } : a)) }
const extra = (n: number, from: number) => Array.from({ length: n }, (_, i) => ({ code: `HIST ${from + i}`, title: 'x', credits: 3, grade: 'A', term: 'Fall 2026', status: 'completed' as const }))
// many credits already (transfer, extra electives) while required courses are still left
const senior: AcademicProfile = { ...soph, attempts: [...soph.attempts, ...extra(10, 110), ...extra(8, 310)] }
const PROFILES: [string, AcademicProfile, { auditMatchesTranscript: boolean }][] = [
  ['sample freshman', sample, { auditMatchesTranscript: true }],
  ['sophomore', soph, { auditMatchesTranscript: true }],
  ['many credits', senior, { auditMatchesTranscript: false }],
  ['Fairfax ECON student', syntheticProfile(), { auditMatchesTranscript: true }],
]
const cr = (m: { courses: { credits: number }[] }) => m.courses.reduce((n, x) => n + x.credits, 0)

function answers(nextTerm: string): QuickAnswers[] {
  const out: QuickAnswers[] = []
  for (const next of ['study', 'leave', 'military', 'intern'] as const)
    for (const fairfax of ['lastTwo', 'no', 'term', 'unsure'] as const)
      for (const load of [null, 12, 15, 18] as const)
        for (const aims of [[], ['gpa']] as QuickAnswers['aims'][])
          for (const internClasses of next === 'intern' ? [false, true] : [false])
            out.push({
              next,
              fairfax,
              load,
              aims,
              ...(next === 'leave' ? { awayStart: nextTerm, awayTerms: 2 } : {}),
              ...(next === 'intern' ? { awayTerms: 1, internClasses } : {}),
              ...(fairfax === 'term' ? { fairfaxTerm: 'Fall 2029' } : {}),
            })
  return out
}

describe('plans pass a counselor sanity read', () => {
  for (const [name, p, opt] of PROFILES) {
    test(name, () => {
      const bad: string[] = []
      const nt = codePlans(p, '', { lang: 'ko' }).nextTerm
      const st = computeStanding(p.attempts)
      const korea = p.student.campus === 'GMU Korea'
      const done = new Set(p.attempts.filter((a) => a.status === 'in_progress' || (a.status === 'completed' && a.grade && !/^(F|W|NC)$/.test(a.grade))).map((a) => a.code))
      for (const q of answers(nt)) {
        const pre = toConstraints(q, nt)
        const caps = toTermCaps(q, nt)
        const r = codePlans(p, toGoalText(q, nt, 'ko'), { lang: 'ko', preset: pre, termCaps: caps })
        const tag = `${q.next}${q.internClasses ? '+classes' : ''}/${q.fairfax}/${q.load ?? '-'}`
        for (const s of r.validation.severe) bad.push(`${tag} severe: ${s}`)
        for (const c of r.candidates) {
          const rows = c.strategy.semesters
          const id = `${tag} [${c.policy}] ${rows.map((m) => `${m.term.replace(/(\w\w)\w+ 20(\d\d)/, '$1$2')}${m.campus[0]}${cr(m)}`).join(' ')}`
          const v = r.validation.strategies.find((x) => x.strategy.id === c.strategy.id)
          const study = rows.filter((m) => m.kind === 'study' && m.courses.length > 0)
          const regularFairfax = rows.filter((m) => m.kind === 'study' && m.campus === 'Fairfax')
          const capped = (term: string) => term in caps || (q.load !== null && q.load < 12)
          const noSlack = study.slice(0, -1).every((m) => cr(m) <= 12 || capped(m.term))
          for (const is of v?.issues ?? []) {
            if (is.severity === 'info' || is.kind === 'near_duplicate_strategy') continue
            // the second Fairfax term can't be filled when every earlier term is already at the 12-credit minimum
            if (is.kind === 'fairfax_two_semesters' && noSlack) continue
            bad.push(`${id} validator ${is.kind}: ${is.message}`)
          }
          // 10. term names and order
          rows.forEach((m, i) => {
            if (!parseTerm(m.term)) bad.push(`${id} bad term name ${m.term}`)
            if (i > 0 && compareTerms((rows[i - 1] as (typeof rows)[number]).term, m.term) >= 0) bad.push(`${id} terms out of order`)
            if ((m.kind === 'summer') !== /^Summer/.test(m.term)) bad.push(`${id} ${m.term} kind ${m.kind}`)
          })
          if (rows[0] && compareTerms(rows[0].term, nt) < 0) bad.push(`${id} starts before ${nt}`)
          // 4. no duplicates, nothing already passed or in progress
          const codes = rows.flatMap((m) => m.courses.map((x) => x.code))
          const dup = codes.filter((x, i) => codes.indexOf(x) !== i)
          if (dup.length) bad.push(`${id} duplicate ${dup.join(',')}`)
          const again = codes.filter((x) => done.has(x))
          if (again.length) bad.push(`${id} already taken ${again.join(',')}`)
          // 5./7. 120 credits, 45 upper, not far past 120
          const total = st.earnedCredits + st.inProgressCredits + rows.reduce((n, m) => n + cr(m), 0)
          if (total < 120) bad.push(`${id} total ${total} < 120`)
          if (opt.auditMatchesTranscript && total > 123) bad.push(`${id} total ${total} > 120 by more than one course`)
          if ((v?.computed.projectedUpperCredits ?? 0) < 45) bad.push(`${id} upper ${v?.computed.projectedUpperCredits} < 45`)
          // 6. the chosen conditions hold
          const leave = rows.filter((m) => m.kind === 'leave').map((m) => m.term)
          if (leave.join() !== pre.leaveTerms.filter((t) => compareTerms(t, rows.at(-1)?.term ?? t) <= 0).join()) bad.push(`${id} leave terms ${leave.join(',')} != ${pre.leaveTerms.join(',')}`)
          if (q.load !== null) for (const m of study) if (cr(m) > q.load + 2 || (cr(m) > q.load && !m.courses.some((x) => x.credits <= 2))) bad.push(`${id} ${m.term} ${cr(m)} cr > chosen ${q.load}`)
          for (const [t, cap] of Object.entries(caps)) if (rows.some((m) => m.term === t && cr(m) > cap)) bad.push(`${id} ${t} over internship cap ${cap}`)
          if (korea) {
            if (q.fairfax === 'no' && rows.some((m) => m.campus === 'Fairfax')) bad.push(`${id} Fairfax though "not going"`)
            if (q.fairfax === 'lastTwo' && study.slice(-2).some((m) => m.campus !== 'Fairfax')) bad.push(`${id} last two not at Fairfax`)
            if (q.fairfax === 'term' && regularFairfax.some((m) => !pre.fairfaxTerms.includes(m.term))) bad.push(`${id} Fairfax outside the chosen terms`)
            if (regularFairfax.length > 2) bad.push(`${id} ${regularFairfax.length} regular Fairfax terms`)
          }
          // 1. money: summers only in the fast plan; extra tuition only when the plan or the student asks for >15
          if (c.policy !== 'fast' && rows.some((m) => m.kind === 'summer' && m.courses.length > 0)) bad.push(`${id} summer in a non-fast plan`)
          if (c.policy !== 'fast' && !(q.load !== null && q.load > 15) && costSignalsOf(rows, 'ko').overloadTerms.length) bad.push(`${id} extra tuition`)
          // 2. no part-time middle term, no 6-then-18 swings
          for (const m of study.slice(0, -1)) if (cr(m) < 12 && !capped(m.term)) bad.push(`${id} ${m.term} only ${cr(m)} cr mid-plan`)
          for (let i = 1; i < study.length - 1; i++) {
            const a = study[i - 1] as (typeof study)[number]
            const b = study[i] as (typeof study)[number]
            if (Math.abs(cr(a) - cr(b)) >= 7 && !capped(a.term) && !capped(b.term)) bad.push(`${id} ${a.term}→${b.term} jumps ${cr(a)}→${cr(b)}`)
          }
          // 9. a last term of one or two courses only when it can't be avoided, and then the card says why
          const last = study.at(-1)
          if (last && study.length > 1 && cr(last) <= 6 && !/마지막 학기/.test(c.strategy.risks[0]?.text ?? '')) bad.push(`${id} last term ${cr(last)} cr without a reason`)
          // 8. one graduation term everywhere
          const lastTerm = rows.filter((m) => m.courses.length > 0).at(-1)?.term
          if (c.metrics.graduationTerm !== lastTerm) bad.push(`${id} metrics ${c.metrics.graduationTerm} != last term ${lastTerm}`)
          if (v?.computed.graduationTerm && v.computed.graduationTerm !== lastTerm) bad.push(`${id} computed ${v.computed.graduationTerm} != last term ${lastTerm}`)
        }
      }
      expect([...new Set(bad)].slice(0, 15)).toEqual([])
    })
  }
})
