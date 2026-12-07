import { resolveProgram } from '../../ai/knowledge'
import { computeStanding, type PrereqMap } from '../../lib/engine'
import { backupPlanFor, costSignalsOf } from '../../plan/costAndBackup'
import type { AcademicProfile } from '../../lib/types'
import type { Lang } from '../apiTypes'
import type { Evaluated } from '../plan'
import type { Analysis, Finding, Strategy } from '../model'

const P = {
  ko: {
    print: '어드바이저 상담용 1페이지 인쇄',
    title: 'Academic Advisor 상담용 요약',
    profile: '프로필',
    standing: (earned: number, upper: number, prog: number) => `취득 ${earned}학점 · 상급 ${upper}학점 · 수강 중 ${prog}학점`,
    plan: '고른 전략',
    recBadge: 'AI 추천',
    recWhy: '추천 이유',
    summary: '전략 요약',
    grad: '학점 기준 졸업 예상',
    term: '학기', campus: '캠퍼스', courses: '과목',
    kind: { study: '수강', leave: '휴학', summer: '계절학기', intern: '인턴' },
    undecided: '과목 미정',
    risks: '위험·확인할 점',
    tuition: '학비·등록금 확인',
    planB: (term: string) => `수강신청 마감·대기 대응 (${term} Plan B)`,
    bottlenecks: '먼저 잡을 과목',
    backups: '대체 후보',
    questions: 'Academic Advisor에게 물어볼 것',
    none: '없음',
    note: '참고용 계획입니다. 개설 여부와 요건 충족은 Academic Advisor·공식 Degree Audit으로 확인하세요. 이름·학번은 넣지 않았어요.',
  },
  en: {
    print: 'Print 1-page advisor sheet',
    title: 'Academic Advisor meeting summary',
    profile: 'Profile',
    standing: (earned: number, upper: number, prog: number) => `${earned} credits earned · ${upper} upper-level · ${prog} in progress`,
    plan: 'Chosen strategy',
    recBadge: 'AI recommended',
    recWhy: 'Why recommended',
    summary: 'Summary',
    grad: 'Projected graduation (credits)',
    term: 'Term', campus: 'Campus', courses: 'Courses',
    kind: { study: 'Study', leave: 'Leave', summer: 'Summer', intern: 'Internship' },
    undecided: 'to choose',
    risks: 'Risks and checks',
    tuition: 'Tuition & billing flags',
    planB: (term: string) => `If a class is full (${term} Plan B)`,
    bottlenecks: 'Lock in first',
    backups: 'Backup swaps',
    questions: 'Questions for my academic advisor',
    none: 'None',
    note: 'Planning aid only. Confirm offerings and requirements with your academic advisor and the official Degree Audit. No name or ID is included.',
  },
} as const

/** Deduplicates exact and topic-level duplicate risk lines, and drops summer-only risks when the plan has no summers. */
export function filterPrintRisks(risks: readonly string[], hasSummer: boolean): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  const topics = new Set<string>()
  for (const raw of risks) {
    const text = raw.trim()
    if (!text) continue
    if (!hasSummer && /(?:여름|계절학기|\bsummer\b)/i.test(text)) continue
    const norm = text.toLowerCase().replace(/[\s.·,]+/g, ' ')
    if (seen.has(norm)) continue
    const topic =
      /(?:개설\s*(?:여부|학기)|offered every|offerings? (?:are|is) (?:unknown|not))/i.test(text)
        ? 'offerings'
        : /(?:45\s*학점|upper-level|상위레벨|상급\s*\(?300)/i.test(text) && /(?:FREE|과목 미정|선택|elective)/i.test(text)
          ? 'upper-free'
          : null
    if (topic && topics.has(topic)) continue
    if (topic) topics.add(topic)
    seen.add(norm)
    out.push(text)
  }
  return out.slice(0, 8)
}

/** Deduplicates exact and near-duplicate 6-7/7-8 Fairfax advisor questions. */
export function filterPrintQuestions(questions: readonly string[]): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  let has67 = false
  for (const raw of questions) {
    const text = raw.trim()
    if (!text) continue
    const norm = text.toLowerCase().replace(/\s+/g, ' ')
    if (seen.has(norm)) continue
    const is67 = /6-7/.test(text) && /7-8/.test(text)
    if (is67 && has67) continue
    if (is67) has67 = true
    seen.add(norm)
    out.push(text)
  }
  return out.slice(0, 8)
}

/** Named courses, then one "to choose N cr" entry for open slots (FREE codes or code-filled credits). */
function coursesCell(courses: Strategy['semesters'][number]['courses'], undecided: string): string {
  const open = courses.filter((c) => c.source === 'code-fill' || /^FREE\b/.test(c.code))
  const named = courses.filter((c) => !open.includes(c)).map((c) => c.code)
  const credits = open.reduce((n, c) => n + c.credits, 0)
  const parts = [...named, ...(credits ? [`${undecided} ${credits}cr`] : [])]
  return parts.length ? parts.join(', ') : '—'
}

/** Button that prints the advisor sheet (the print stylesheet shows only `.print-sheet`). */
export function PrintButton({ lang }: { lang: Lang }) {
  return <button type="button" className="btn sm" onClick={() => window.print()}>{P[lang].print}</button>
}

/**
 * One printable page for an advisor meeting: profile summary, the chosen strategy by term, risks and questions.
 * Hidden on screen; shown alone by `@media print`.
 */
export function PrintSheet({ profile, strategy, evaluation, analysis, findings, prereqs = {}, lang }: { profile: AcademicProfile; strategy: Strategy; evaluation?: Evaluated; analysis: Analysis | null; findings: Finding[]; prereqs?: PrereqMap; lang: Lang }) {
  const L = P[lang]
  const st = computeStanding(profile.attempts)
  const program = resolveProgram(profile.student)?.name ?? profile.student.majors[0] ?? profile.student.program[0] ?? ''
  const hasSummer = strategy.semesters.some((m) => m.kind === 'summer' && m.courses.length > 0)
  const cost = costSignalsOf(strategy.semesters, lang)
  const backup = backupPlanFor(strategy, profile, prereqs, lang)
  const uniqueRisks = filterPrintRisks(
    [...strategy.risks.map((r) => r.text), ...findings.filter((f) => f.kind === 'risk' && f.severity !== 'low').map((f) => f.title)],
    hasSummer,
  )
  const questions = filterPrintQuestions(analysis?.advisorQuestions ?? [])
  const isRec = analysis?.recommendedId === strategy.id
  const why = isRec && analysis?.recommendWhy ? analysis.recommendWhy : strategy.thesis
  return (
    <section className="print-sheet" aria-hidden="true">
      <h1>{L.title}</h1>
      <p className="ps-meta">{new Date().toISOString().slice(0, 10)}</p>
      <h2>{L.profile}</h2>
      <p>{program}{profile.student.catalogYear ? ` · Catalog ${profile.student.catalogYear}` : ''}{st.gpa === null ? '' : ` · GPA ${st.gpa.toFixed(2)}`}</p>
      <p>{L.standing(st.earnedCredits, st.upperLevelCredits, st.inProgressCredits)}</p>
      <h2>{L.plan}: {strategy.name}{isRec ? ` (${L.recBadge})` : ''}</h2>
      <p>{L.grad}: <b>{evaluation?.gradTerm ?? '—'}</b>{evaluation ? ` · ${evaluation.credits}cr` : ''}</p>
      {cost.hasFlags ? <p className="ps-why"><b>{L.tuition}:</b> {cost.tags.join(' · ')}</p> : null}
      {why ? <p className="ps-why"><b>{isRec && analysis?.recommendWhy ? L.recWhy : L.summary}:</b> {why}</p> : null}
      <table>
        <thead><tr><th>{L.term}</th><th>{L.campus}</th><th>{L.courses}</th></tr></thead>
        <tbody>
          {strategy.semesters.map((m) => (
            <tr key={m.term}>
              <td>{m.term}{m.kind !== 'study' ? ` (${L.kind[m.kind]})` : ''}</td>
              <td>{m.kind === 'leave' ? '—' : m.campus ?? ''}</td>
              <td>{coursesCell(m.courses, L.undecided)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2>{L.risks}</h2>
      {uniqueRisks.length ? <ul>{uniqueRisks.map((r, i) => <li key={i}>{r}</li>)}</ul> : <p>{L.none}</p>}
      {backup && backup.term ? (
        <>
          <h2>{L.planB(backup.term)}</h2>
          {backup.bottlenecks.length ? <p><b>{L.bottlenecks}:</b> {backup.bottlenecks.map((b) => `${b.code} (→ ${b.unlocks.slice(0, 2).join(', ')})`).join(' · ')}</p> : null}
          {backup.backups.length ? <p><b>{L.backups}:</b> {backup.backups.map((b) => `${b.code} (${b.reason})`).join(' / ')}</p> : null}
          <ul>{backup.checklist.slice(0, 3).map((item, i) => <li key={i}>{item}</li>)}</ul>
        </>
      ) : null}
      <h2>{L.questions}</h2>
      {questions.length ? <ol>{questions.map((q, i) => <li key={i}>{q}</li>)}</ol> : <p>{L.none}</p>}
      <p className="ps-note">{L.note}</p>
    </section>
  )
}
