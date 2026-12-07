import { resolveProgram } from '../../ai/knowledge'
import { computeStanding } from '../../lib/engine'
import type { AcademicProfile } from '../../lib/types'
import type { Lang } from '../apiTypes'
import type { Evaluated } from '../plan'
import type { Analysis, Finding, Strategy } from '../model'

const P = {
  ko: {
    print: '상담용 1페이지 인쇄',
    title: '지도교수 상담용 요약',
    profile: '프로필',
    standing: (earned: number, upper: number, prog: number) => `취득 ${earned}학점 · 상급 ${upper}학점 · 수강 중 ${prog}학점`,
    plan: '고른 전략',
    grad: '학점 기준 졸업 예상',
    term: '학기', campus: '캠퍼스', courses: '과목',
    kind: { study: '수강', leave: '휴학', summer: '계절학기', intern: '인턴' },
    undecided: '과목 미정',
    risks: '위험·확인할 점',
    questions: 'advisor에게 물어볼 것',
    none: '없음',
    note: '참고용 계획입니다. 개설 여부와 요건 충족은 지도교수·공식 Degree Audit으로 확인하세요. 이름·학번은 넣지 않았어요.',
  },
  en: {
    print: 'Print 1-page advisor sheet',
    title: 'Advisor meeting summary',
    profile: 'Profile',
    standing: (earned: number, upper: number, prog: number) => `${earned} credits earned · ${upper} upper-level · ${prog} in progress`,
    plan: 'Chosen strategy',
    grad: 'Projected graduation (credits)',
    term: 'Term', campus: 'Campus', courses: 'Courses',
    kind: { study: 'Study', leave: 'Leave', summer: 'Summer', intern: 'Internship' },
    undecided: 'to choose',
    risks: 'Risks and checks',
    questions: 'Questions for my advisor',
    none: 'None',
    note: 'Planning aid only. Confirm offerings and requirements with your advisor and the official Degree Audit. No name or ID is included.',
  },
} as const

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
export function PrintSheet({ profile, strategy, evaluation, analysis, findings, lang }: { profile: AcademicProfile; strategy: Strategy; evaluation?: Evaluated; analysis: Analysis | null; findings: Finding[]; lang: Lang }) {
  const L = P[lang]
  const st = computeStanding(profile.attempts)
  const program = resolveProgram(profile.student)?.name ?? profile.student.majors[0] ?? profile.student.program[0] ?? ''
  const risks = [...strategy.risks.map((r) => r.text), ...findings.filter((f) => f.kind === 'risk' && f.severity !== 'low').map((f) => f.title)]
  const uniqueRisks = [...new Set(risks)].slice(0, 8)
  const questions = (analysis?.advisorQuestions ?? []).slice(0, 8)
  return (
    <section className="print-sheet" aria-hidden="true">
      <h1>{L.title}</h1>
      <p className="ps-meta">{new Date().toISOString().slice(0, 10)}</p>
      <h2>{L.profile}</h2>
      <p>{program}{profile.student.catalogYear ? ` · Catalog ${profile.student.catalogYear}` : ''}{st.gpa === null ? '' : ` · GPA ${st.gpa.toFixed(2)}`}</p>
      <p>{L.standing(st.earnedCredits, st.upperLevelCredits, st.inProgressCredits)}</p>
      <h2>{L.plan}: {strategy.name}</h2>
      <p>{L.grad}: <b>{evaluation?.gradTerm ?? '—'}</b>{evaluation ? ` · ${evaluation.credits}cr` : ''}</p>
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
      <h2>{L.questions}</h2>
      {questions.length ? <ol>{questions.map((q, i) => <li key={i}>{q}</li>)}</ol> : <p>{L.none}</p>}
      <p className="ps-note">{L.note}</p>
    </section>
  )
}
