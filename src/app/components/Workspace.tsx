import { useLayoutEffect, useRef, useState } from 'react'
import { aiKeyLines } from '../aiSummary'
import { useElapsed } from './GoalStep'
import type { FormEvent } from 'react'
import { resolveProgram } from '../../ai/knowledge'
import { computeStanding } from '../../lib/engine'
import { courseDiffCount } from '../../ai/diff'
import { orderFindings } from '../findingOrder'
import { addNextSemester, isPlaceholder, startTermFor, undecidedCredits } from '../plan'
import { useStore } from '../store'
import { Brand, ErrorBanner, StepBar, Utility } from './Chrome'
import { Compare, isFairfax } from './Compare'
import { FindingList } from './Findings'
import { BASES, IconSend, Source } from './Glyphs'
import { headlineFor } from '../headline'
import { ConsentPrompt, SendConsent } from './PrivacyNotice'
import { useSendConsent, useStoreConsent } from '../consent'
import { FeedbackForm } from './Feedback'
import { PrintButton, PrintSheet } from './PrintSheet'
import { RingFor } from './ProfileCheck'
import { CorePick, openSlotText, TermPlan } from './TermPlan'
import { HelpLinks } from './HelpLinks'
import { gradOrdinal, ordinalLabel, regularTermsDone } from '../planStrip'
import { backupPlanFor } from '../../plan/costAndBackup'
import { MajorNotice } from './MajorNotice'
import { LINKS } from '../help'
import { conditionsLine } from '../quick'

export function Workspace() {
  const s = useStore()
  const { t, profile } = s
  if (!profile) return null
  const ko = s.lang === 'ko'
  const strategy = s.strategies.find((plan) => plan.id === s.selectedId)
  const evaluation = strategy ? s.evals.get(strategy.id) : undefined
  const name = resolveProgram(profile.student)?.name ?? profile.student.majors[0] ?? profile.student.program[0] ?? t('prof.major')
  const standing = computeStanding(profile.attempts)
  const gpa = standing.gpa
  const findings = orderFindings([...s.localFindings, ...(s.analysis?.findings ?? [])])
  const rec = s.strategies.find((plan) => plan.id === s.analysis?.recommendedId && !s.evals.get(plan.id)?.errors && s.evals.get(plan.id)?.gradTerm)
  const undecided = strategy ? undecidedCredits(strategy) : 0
  const backup = strategy ? backupPlanFor(strategy, profile, s.prereqs, s.lang) : null
  // the headline always describes the plan on screen (the selected card), never a different one
  const gradOrd = strategy && evaluation?.gradTerm && !evaluation.errors ? gradOrdinal(strategy.semesters, regularTermsDone(profile.attempts)) : null
  const upperAt = evaluation?.validation.terms.find((x) => x.cumulativeUpper >= 45)?.term ?? null
  const headline = strategy && evaluation?.gradTerm && !evaluation.errors ? (ko ? `${evaluation.gradTerm} 졸업` : `Graduate ${evaluation.gradTerm}`) : headlineFor(evaluation ? { errors: evaluation.errors, gradTerm: evaluation.gradTerm, shortfall: evaluation.shortfall, upperShortfall: evaluation.validation.upperShortfall } : undefined, t)
  const hasFairfaxTrack = strategy ? strategy.semesters.some(isFairfax) : s.quick.fairfax !== 'no'
  const nextSem = backup?.term ? strategy?.semesters.find((m) => m.term === backup.term) : undefined
  const nextCr = nextSem ? nextSem.courses.reduce((n, c) => n + c.credits, 0) : 0
  const cond = conditionsLine(s.quick, s.nextTerm, ko ? 'ko' : 'en')
  const campusTrack = hasFairfaxTrack ? 'Songdo → Fairfax' : ko ? 'Songdo (송도만)' : 'Songdo only'

  return (
    <div className="app">
      <aside className="side" aria-label={t('goal.profile')}>
        <Brand onClick={() => s.go('landing')} />

        <div className="prof-card">
          <div className="prof">
            <RingFor profile={profile} t={t} />
            <div className="p-info">
              <strong>{name}</strong>
              <p className="muted num">
                {ko
                  ? `취득 ${standing.earnedCredits}${standing.inProgressCredits > 0 ? ` + 수강 중 ${standing.inProgressCredits}` : ''} / 120학점`
                  : `${standing.earnedCredits} earned${standing.inProgressCredits > 0 ? ` + ${standing.inProgressCredits} in progress` : ''} / 120 cr`}
              </p>
            </div>
          </div>
          <dl className="p-bars num">
            <div>
              <dt>{ko ? '누적 GPA' : 'Cumulative GPA'}</dt>
              <dd>{gpa === null ? '—' : gpa.toFixed(2)}</dd>
            </div>
            <div>
              <dt>{ko ? '300번대 이상' : 'Upper (300+)'}</dt>
              <dd>
                {standing.upperLevelCredits} / 45{ko ? '학점' : ' cr'}
              </dd>
            </div>
            <div>
              <dt>{ko ? '캠퍼스 트랙' : 'Campus track'}</dt>
              <dd>{campusTrack}</dd>
            </div>
          </dl>
        </div>

        {s.isSample ? <span className="sample-tag">{t('prof.sample')}</span> : null}
        <MajorNotice compact />
        {s.goal ? (
          <details className="ask-note">
            <summary>{t('ws.goalNote')}</summary>
            <p>{s.goal}</p>
          </details>
        ) : null}

        <div className="side-actions">
          <button className="tbtn" disabled={!!s.busy} onClick={() => s.go('profile')}>
            {t('goal.profile')}
          </button>
          <button className="tbtn" disabled={!!s.busy} onClick={() => s.go('goal')}>
            {t('ws.editGoal')}
          </button>
        </div>

        <div className="side-foot">
          {strategy ? <PrintButton lang={s.lang} /> : null}
          <div className="side-links">
            <a href={LINKS.stellic} target="_blank" rel="noopener noreferrer">
              Stellic ↗
            </a>
            <a href={LINKS.patriotWeb} target="_blank" rel="noopener noreferrer">
              Patriot Web ↗
            </a>
          </div>
        </div>
      </aside>

      <main className="main">
        <div className="ws-util">
          <Utility />
        </div>
        {s.error ? (
          <ErrorBanner
            text={t(s.error.scope === 'revise' && s.error.kind !== 'quota' ? 'err.revise' : `err.${s.error.kind === 'aborted' ? 'unavailable' : s.error.kind}`)}
            onRetry={s.error.scope === 'analyze' && s.goal && !s.busy ? () => void s.runAdvise(s.goalExtra) : undefined}
            retryLabel={t('err.retry')}
            onClose={s.dismissError}
            closeLabel={t('err.dismiss')}
          />
        ) : null}
        {s.error ? (
          <ConsentPrompt
            lang={s.lang}
            disabled={!!s.busy}
            onContinue={() => {
              const last = [...s.history].reverse().find((m) => m.role === 'user')
              s.dismissError()
              if (s.error?.scope === 'revise' && last) void s.sendRevise(last.text)
              else void s.runAdvise(s.goalExtra)
            }}
          />
        ) : null}

        <header className="top">
          <div className="top-row">
            <StepBar at={3} />
            <button type="button" className="btn sm restart" disabled={!!s.busy} onClick={() => s.go('landing')}>
              {ko ? '처음부터' : 'Start over'}
            </button>
          </div>
          {strategy ? (
            <p className="h1-kicker">
              {ko ? '보고 있는 계획' : 'Viewing'} · <b>{strategy.name}</b>
              {rec?.id === strategy.id ? <span className="rec">{t('ws.recommended')}</span> : null}
            </p>
          ) : null}
          <h1 className="h1" aria-live="polite">
            {headline}
            {gradOrd ? <small className="h1-ord num">{ordinalLabel(gradOrd, ko ? 'ko' : 'en')}</small> : null}
          </h1>
          {upperAt ? (
            <p className="milestones num">
              {ko ? `300번대 45학점은 ${upperAt}에 채워요` : `45 upper-level credits reached in ${upperAt}`}
            </p>
          ) : null}
          <p className="cond-line">
            <b>{s.isSample ? (ko ? '예시 학생 조건' : 'Sample student') : ko ? '조건' : 'Conditions'}</b> · {cond}{' '}
            <button type="button" className="link" disabled={!!s.busy} onClick={() => s.go('goal')}>
              {ko ? '바꾸기' : 'Change'}
            </button>
          </p>
          <details className="calc-basis">
            <summary>{ko ? '학칙 기준 자동 계산 · 2026년 12월 기준' : 'Calculated from catalog rules · as of Dec 2026'}</summary>
            <p>
              {t('ws.validated')}
              {undecided > 0 ? ` · ${t('ws.codeFillLine', { n: undecided })}` : ''}
            </p>
          </details>
          {s.analysis?.understanding ? (
            <details className="understood">
              <summary>{t('ws.understood')}</summary>
              <p>{s.analysis.understanding}</p>
            </details>
          ) : null}
        </header>

        {strategy && nextSem && backup ? (
          <section className="next-sum" aria-label={ko ? '다음 학기' : 'Next term'}>
            <h2 className="h2">
              {ko ? `다음 학기 ${nextSem.term} 추천 과목` : `Next term ${nextSem.term}: suggested courses`} <small className="num">{ko ? `${nextCr}학점 · ${strategy.name}` : `${nextCr} cr · ${strategy.name}`}</small>
            </h2>
            <ul className="next-courses">
              {nextSem.courses.map((c, i) =>
                c.source === 'core-pick' ? (
                  <li key={`${c.code}-${i}`} className="num pick">
                    <CorePick strategy={strategy} term={nextSem.term} index={i} course={c} compact />
                  </li>
                ) : (
                  <li key={`${c.code}-${i}`} className="num">
                    {c.source === 'code-fill' || isPlaceholder(c.code) ? openSlotText(c, s.lang, s.t) : c.code}
                  </li>
                ),
              )}
            </ul>
            {s.waitAlts.map((w) =>
              w.alts.length ? (
                <p key={w.code} className="bp-line wait-line">
                  <b>{ko ? `${w.code} 대기 실패 시: ` : `If ${w.code} stays waitlisted: `}</b>
                  {w.alts.map((a) => a.code).join(' → ')}
                  <small>
                    {ko
                      ? ` 같은 요건(${w.alts[0]!.cats.join('·')})${w.alts[0]!.atSongdo ? ` · ${nextSem.term} 송도 개설 목록` : ''} · 시간표 겹침·18학점 이하 확인`
                      : ` same requirement (${w.alts[0]!.cats.join(', ')})${w.alts[0]!.atSongdo ? ` · on the ${nextSem.term} Songdo list` : ''} · check time clashes and the 18-credit cap`}
                  </small>
                </p>
              ) : null,
            )}
            {backup.backups.length ? (
              <p className="bp-line">
                <b>{ko ? 'Plan B (마감·대기 시): ' : 'Plan B (if full/waitlisted): '}</b>
                {backup.backups.map((b) => b.code).join(' · ')}
              </p>
            ) : null}
            <p className="next-go">
              <a href={LINKS.patriotWeb} target="_blank" rel="noopener noreferrer">
                {ko ? 'Patriot Web에서 수강신청 ↗' : 'Register in Patriot Web ↗'}
              </a>
            </p>
          </section>
        ) : null}

        {strategy ? <AiBox recName={rec?.name} /> : null}
        {strategy && s.branches.length ? <GradeBranches /> : null}
        {strategy && s.calendar.length ? <DecisionCalendar /> : null}

        {strategy ? (
          <>
            <section className="cmp-sec" aria-label={t('ws.compare')}>
              <Compare
                strategies={s.strategies}
                evals={s.evals}
                doneTerms={regularTermsDone(profile.attempts)}
                selectedId={strategy.id}
                recommendedId={rec?.id}
                onSelect={s.select}
                t={t}
                nameOf={(plan) => plan.name}
              />
            </section>

            <section className="board-sec" aria-label={t('ws.plan')}>
              <div className="board-head">
                <h2 className="h2">
                  {t('ws.plan')} <small>{strategy.name}</small>
                </h2>
                <p className="edit-guide">
                  {ko ? (
                    <>
                      예정 과목·개설 여부는{' '}
                      <a href={LINKS.stellic} target="_blank" rel="noopener noreferrer">
                        Stellic
                      </a>
                      ·
                      <a href={LINKS.patriotWeb} target="_blank" rel="noopener noreferrer">
                        Patriot Web
                      </a>
                      에서 확인하세요.
                    </>
                  ) : (
                    <>
                      Verify offerings and requirements in{' '}
                      <a href={LINKS.stellic} target="_blank" rel="noopener noreferrer">
                        Stellic
                      </a>{' '}
                      &amp;{' '}
                      <a href={LINKS.patriotWeb} target="_blank" rel="noopener noreferrer">
                        Patriot Web
                      </a>
                      .
                    </>
                  )}
                </p>
              </div>
              <TermPlan key={strategy.id} strategy={strategy} />
              <div className="board-foot">
                <button className="btn sm" disabled={!!s.busy} onClick={() => s.edit(strategy.id, (plan) => addNextSemester(plan, startTermFor(profile)), t('ws.addTerm'))}>
                  {t('ws.addTerm')}
                </button>
              </div>
            </section>

            <details className="lower-fold" id="ws-detail">
              <summary>{ko ? '자세히: 장단점 · 확인할 것 · 수강신청 대비' : 'Details: pros & cons · checks · registration backup'}</summary>
            <section className="lower" aria-label={ko ? '계획 분석과 실행 계획' : 'Insights and next steps'}>
              <article className="panel">
                <h3>
                  {ko ? '계획 분석' : 'Plan analysis'}
                  {s.provider ? <span className="ai-tag">{ko ? 'AI 상담' : 'AI advice'}</span> : null}
                </h3>
                {rec && s.analysis?.recommendWhy ? (
                  <p className="rec-why">
                    <b>
                      {t('ws.recommended')} · {rec.name}:{' '}
                    </b>
                    {s.analysis.recommendWhy}
                  </p>
                ) : null}
                {strategy.thesis ? <p className="panel-lead">{strategy.thesis}</p> : null}
                {strategy.pros.length || strategy.cons.length || strategy.risks.length ? (
                  <ul className="panel-claims">
                    {[...strategy.pros, ...strategy.cons, ...strategy.risks].map((claim, i) => (
                      <li key={i}>
                        {claim.text} <Source basis={claim.basis} t={t} />
                      </li>
                    ))}
                  </ul>
                ) : null}

                <div className="panel-sub">
                  <h4>{t('ws.checks')}</h4>
                  {findings.length ? <FindingList items={findings} t={t} max={4} /> : <p className="muted">{t('ws.none')}</p>}
                  {findings.length > 4 ? (
                    <details className="extra-findings">
                      <summary>{t('ws.moreFindings')}</summary>
                      <FindingList items={findings.slice(4)} t={t} max={findings.length} />
                    </details>
                  ) : null}
                  <HelpLinks />
                </div>
              </article>

              <article className="panel">
                {backup && backup.term ? (
                  <div className="panel-sub first">
                    <h3>{ko ? `수강신청 Plan B (${backup.term})` : `Registration Plan B (${backup.term})`}</h3>
                    <div className="bp-body">
                      {backup.bottlenecks.length > 0 ? (
                        <p className="bp-line">
                          <b>{ko ? '먼저 잡을 과목: ' : 'Lock in first: '}</b>
                          {backup.bottlenecks.map((b) => `${b.code} (→ ${b.unlocks.slice(0, 2).join(', ')})`).join(' · ')}
                        </p>
                      ) : null}
                      <p className="bp-line">
                        <b>{ko ? '대체 과목: ' : 'Backups: '}</b>
                        {backup.backups.map((b) => `${b.code} (${b.reason})`).join(' / ')}
                      </p>
                      <details className="bp-fold">
                        <summary>{ko ? '대기·마감 대응 체크리스트' : 'Waitlist & closed-class checklist'}</summary>
                        <ul>
                          {backup.checklist.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                      </details>
                      <p className="bp-links">
                        <a href={LINKS.waitlists} target="_blank" rel="noopener noreferrer">
                          {ko ? 'GMU 대기(Waitlist) 규정 ↗' : 'GMU Waitlist policy ↗'}
                        </a>
                        <a href={LINKS.patriotWeb} target="_blank" rel="noopener noreferrer">
                          {ko ? 'Patriot Web 수강신청 ↗' : 'Patriot Web registration ↗'}
                        </a>
                      </p>
                    </div>
                  </div>
                ) : null}

                {s.analysis?.advisorQuestions?.length ? (
                  <div className="panel-sub">
                    <h4>{t('ws.questions')}</h4>
                    <ol className="panel-ol">
                      {s.analysis.advisorQuestions.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ol>
                  </div>
                ) : null}

                {s.analysis?.nextActions?.length ? (
                  <div className="panel-sub">
                    <h4>{t('ws.actions')}</h4>
                    <ul className="panel-ul">
                      {s.analysis.nextActions.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                <div className="legend" aria-label={t('basis.legend')}>
                  {BASES.map((basis) => (
                    <span className="lg" key={basis}>
                      <Source basis={basis} t={t} />
                      {t(`basis.${basis}`)}
                    </span>
                  ))}
                </div>
              </article>
            </section>
            </details>

            <div className="ws-end">
              <details className="ws-fb-fold">
                <summary>{ko ? '이 결과가 도움이 됐나요? 의견 남기기' : 'Was this helpful? Leave feedback'}</summary>
                <section className="ws-feedback" aria-label={ko ? '의견' : 'Feedback'}>
                  <FeedbackForm allowCase id="fb-result" />
                </section>
              </details>
            </div>
          </>
        ) : (
          <p>{t('ws.noStrategies')}</p>
        )}
      </main>

      {strategy ? <RevisionDock /> : null}
      {strategy ? <PrintSheet profile={profile} strategy={strategy} evaluation={evaluation} analysis={s.analysis} findings={findings} prereqs={s.prereqs} lang={s.lang} /> : null}
    </div>
  )
}

/** What changes with the grade of a course the student is taking now: GPA, next term and graduation, per grade. */
function GradeBranches() {
  const s = useStore()
  const ko = s.lang === 'ko'
  const mk = /korea/i.test(s.profile?.student.campus ?? '')
  const table = (b: (typeof s.branches)[number]) => (
    <table className="br-table">
      <thead>
        <tr>
          <th>{ko ? '성적' : 'Grade'}</th>
          <th>{ko ? '누적 GPA' : 'Cum. GPA'}</th>
          <th>{ko ? '다음 학기' : 'Next term'}</th>
          <th>{ko ? '졸업' : 'Graduation'}</th>
        </tr>
      </thead>
      <tbody>
        {b.rows.map((r) => (
          <tr key={r.grade} className={r.band}>
            <td className="num">{r.grade}</td>
            <td className="num">
              {r.gpa.toFixed(2)}
              {mk && r.gpa < 3.5 ? <sup title={ko ? "Dean's Merit 조건(누적 3.5) 아래" : "Below the Dean's Merit 3.5"}>*</sup> : null}
            </td>
            <td>{r.action}</td>
            <td className="num">
              {r.graduationTerm ?? '—'}
              {r.later ? <span className="late">{ko ? ` +${r.later}학기` : ` +${r.later}`}</span> : null}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
  const [first, ...rest] = s.branches
  if (!first) return null
  const head = (b: typeof first) =>
    ko ? `수강 중 ${b.code} · ${b.gates.join('·')}에 ${b.minGrade} 이상 필요` : `Taking ${b.code} now · ${b.gates.join(', ')} needs ${b.minGrade}+`
  return (
    <section className="br-sec" aria-label={ko ? '성적에 따라 달라지는 것' : 'What changes with your grade'}>
      <h2 className="h2">
        {ko ? '성적에 따라 달라져요' : 'Depends on your grade'} <small>{head(first)}</small>
      </h2>
      {table(first)}
      {rest.map((b) => (
        <details key={b.code} className="br-more">
          <summary>{head(b)}</summary>
          {table(b)}
        </details>
      ))}
      <p className="br-note">
        {ko
          ? `GPA는 다른 수강 중 과목을 지금 평균(${first.othersAt.toFixed(2)})으로 계산했어요. 재수강하면 새 성적이 GPA를 대신해요(성적표엔 둘 다 남고, 최대 3번).${mk ? " * 3.5 미만: Dean's Merit 조건(누적 3.5) 아래." : ''}`
          : `GPA assumes your other current courses at your average (${first.othersAt.toFixed(2)}). A retake replaces the grade in the GPA (both stay on the transcript; up to 3 attempts).${mk ? " * Below the Dean's Merit 3.5." : ''}`}
      </p>
    </section>
  )
}

/** v3: the AI strategy document. Key lines first; everything else folded; "what if" updates it (verified again). */
function DocBox() {
  const s = useStore()
  const ko = s.lang === 'ko'
  const [q, setQ] = useState('')
  const busy = s.busy?.kind === 'revise'
  const elapsed = useElapsed(busy ? s.busy?.startedAt : undefined)
  const d = s.doc
  if (!d) return null
  const doc = d.doc
  const send = (e: FormEvent) => {
    e.preventDefault()
    if (!q.trim() || s.busy) return
    void s.askDoc(q)
    setQ('')
  }
  const pairList = (xs: { when: string; action: string }[]) => (
    <dl className="ai-ifthen">
      {xs.map((x, i) => (
        <div key={i}>
          <dt>{x.when}</dt>
          <dd>{x.action}</dd>
        </div>
      ))}
    </dl>
  )
  return (
    <section className="ai-box done doc-box" aria-label={ko ? 'AI 전략' : 'AI strategy'}>
      <h2 className="h2">
        {ko ? 'AI 전략' : 'AI strategy'} <span className="ai-tag">AI</span>
        {d.issues.length ? (
          <span className="doc-badge warn">{ko ? `확인 필요 ${d.issues.length}` : `${d.issues.length} to check`}</span>
        ) : (
          <span className="doc-badge ok">{ko ? '코드 검증 통과' : 'Verified by code'}</span>
        )}
      </h2>
      <ol className="ai-lines">
        {doc.keyLines.slice(0, 3).map((x, i) => (
          <li key={i}>{x}</li>
        ))}
      </ol>
      {d.issues.length ? (
        <details className="doc-issues">
          <summary>{ko ? '코드 검증에서 남은 문제 (Advisor와 확인)' : 'Left open by code verification (check with your advisor)'}</summary>
          <ul>
            {d.issues.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
        </details>
      ) : null}
      {doc.changes?.length ? (
        <p className="doc-changes">
          <b>{ko ? '바뀐 점: ' : 'Changed: '}</b>
          {doc.changes.join(' · ')}
        </p>
      ) : null}
      <details className="ai-deep">
        <summary>{ko ? '전략 문서 전체 보기' : 'Read the full strategy'}</summary>
        {doc.understanding ? <p className="doc-under">{doc.understanding}</p> : null}
        {doc.priorities.length ? (
          <>
            <h3>{ko ? '우선순위' : 'Priorities'}</h3>
            <ol className="doc-pri">
              {doc.priorities.map((p, i) => (
                <li key={i}>
                  <b>{p.title}</b> {p.why}
                </li>
              ))}
            </ol>
          </>
        ) : null}
        <h3>{ko ? `다음 학기 ${doc.nextTerm.term}` : `Next term ${doc.nextTerm.term}`}</h3>
        <ul className="doc-next">
          {doc.nextTerm.courses.map((c, i) => (
            <li key={i}>
              <b className="num">{c.code}</b> {c.why}
            </li>
          ))}
        </ul>
        {doc.nextTerm.alternatives.length ? pairList(doc.nextTerm.alternatives) : null}
        {doc.branches.length ? (
          <>
            <h3>{ko ? '경우별로 할 일' : 'In each case'}</h3>
            {pairList(doc.branches)}
          </>
        ) : null}
        {doc.calendar.length ? (
          <>
            <h3>{ko ? '결정 달력' : 'Decision calendar'}</h3>
            <ol className="cal-list">
              {doc.calendar.map((c, i) => (
                <li key={i}>
                  <span className="cal-when num">{c.date}</span>
                  <span className="cal-what">{c.what}</span>
                </li>
              ))}
            </ol>
          </>
        ) : null}
        {doc.risks.length ? (
          <>
            <h3>{ko ? '위험과 확인할 것' : 'Risks and checks'}</h3>
            <ul className="ai-reasons">
              {doc.risks.map((r, i) => (
                <li key={i}>
                  <b>{r.title}</b> {r.detail}
                </li>
              ))}
            </ul>
          </>
        ) : null}
        {doc.advisorQuestions.length ? (
          <>
            <h3>{ko ? 'Advisor에게 물어볼 것' : 'Ask your advisor'}</h3>
            <ol className="panel-ol">
              {doc.advisorQuestions.map((x, i) => (
                <li key={i}>{x}</li>
              ))}
            </ol>
          </>
        ) : null}
        <p className="br-note">{ko ? '학기별 과목은 아래 계획의 "AI 전략" 카드에 있어요. 학점·졸업 학기는 코드가 다시 계산한 값이에요.' : 'The term-by-term courses are on the "AI strategy" card below; credits and graduation are recomputed by code.'}</p>
      </details>
      <form className="doc-ask" onSubmit={send}>
        <input
          type="text"
          value={q}
          maxLength={1000}
          disabled={!!s.busy}
          placeholder={ko ? '만약 ~라면? 예: MATH 114가 C-면? 2028년에 편입 지원하면?' : 'What if...? e.g. MATH 114 is a C-? I apply to transfer in 2028?'}
          aria-label={ko ? 'AI에게 만약을 물어보기' : 'Ask the AI a what-if'}
          onChange={(e) => setQ(e.target.value)}
        />
        <button type="submit" className="btn sm" disabled={!!s.busy || !q.trim()}>
          {busy ? `${elapsed}s` : ko ? '물어보기' : 'Ask'}
        </button>
      </form>
      {d.asked.length ? <p className="muted small">{ko ? `물어본 것: ${d.asked.join(' / ')}` : `Asked: ${d.asked.join(' / ')}`}</p> : null}
    </section>
  )
}

/** Dated things to decide or file, from the official calendar and policies (code-computed). */
function DecisionCalendar() {
  const s = useStore()
  const ko = s.lang === 'ko'
  const row = (x: (typeof s.calendar)[number], i: number) => (
    <li key={i}>
      <span className="cal-when num">{x.when}</span>
      <span className="cal-what">
        {x.what}
        {x.why ? <small>{x.why}</small> : null}
        {x.url ? (
          <a href={x.url} target="_blank" rel="noopener noreferrer" className="cal-src">
            {ko ? '공식 ↗' : 'Source ↗'}
          </a>
        ) : null}
      </span>
    </li>
  )
  const top = s.calendar.slice(0, 4)
  const rest = s.calendar.slice(4)
  return (
    <section className="cal-sec" aria-label={ko ? '날짜별로 할 일' : 'Dated to-dos'}>
      <h2 className="h2">{ko ? '날짜별로 할 일' : 'What to do, by date'}</h2>
      <ol className="cal-list">{top.map(row)}</ol>
      {rest.length ? (
        <details className="br-more">
          <summary>{ko ? `이후 ${rest.length}개 더` : `${rest.length} more later`}</summary>
          <ol className="cal-list">{rest.map((x, i) => row(x, i + 4))}</ol>
        </details>
      ) : null}
      <p className="br-note">{ko ? 'Mason Korea 학사 일정(바뀔 수 있음) 기준.' : 'From the Mason Korea academic calendar (subject to change).'}</p>
    </section>
  )
}

/**
 * AI advice where a student looks first (right under the next-term courses): the three key lines once the AI has
 * answered, otherwise one big "get AI advice" button. The two required consents open in place when they are missing.
 */
function AiBox({ recName }: { recName?: string }) {
  const s = useStore()
  const ko = s.lang === 'ko'
  const [sendOn] = useSendConsent()
  const [storeOn] = useStoreConsent()
  const sendOk = sendOn && storeOn
  const [asked, setAsked] = useState(false)
  const running = s.busy?.kind === 'analyze'
  const elapsed = useElapsed(running ? s.busy?.startedAt : undefined)
  const openDetail = () => {
    const d = document.getElementById('ws-detail') as HTMLDetailsElement | null
    if (!d) return
    d.open = true
    d.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  if (s.doc) return <DocBox />
  if (s.provider) {
    const lines = aiKeyLines(s.analysis, recName, ko)
    return (
      <section className="ai-box done" aria-label={ko ? 'AI 핵심 조언' : 'AI key advice'}>
        <h2 className="h2">
          {ko ? 'AI 핵심 조언' : 'AI key advice'} <span className="ai-tag">AI</span>
        </h2>
        {lines.length ? (
          <ol className="ai-lines">
            {lines.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ol>
        ) : (
          <p className="muted">{ko ? 'AI가 덧붙인 조언이 없어요. 계획 분석을 보세요.' : 'No extra advice from the AI. See the plan analysis.'}</p>
        )}
        {s.analysis?.ifThen?.length || s.analysis?.reasons?.length ? (
          <details className="ai-deep">
            <summary>{ko ? '펼쳐 보기: 경우별로 할 일 · 근거' : 'More: what to do in each case · reasons'}</summary>
            {s.analysis.ifThen?.length ? (
              <dl className="ai-ifthen">
                {s.analysis.ifThen.map((x, i) => (
                  <div key={i}>
                    <dt>{x.when}</dt>
                    <dd>{x.action}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
            {s.analysis.reasons?.length ? (
              <ul className="ai-reasons">
                {s.analysis.reasons.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            ) : null}
          </details>
        ) : null}
        <button type="button" className="link ai-more" onClick={openDetail}>
          {ko ? '자세히: 계획 장단점 · 확인할 것' : 'Details: pros & cons · checks'}
        </button>
      </section>
    )
  }
  return (
    <section className="ai-box" aria-label={ko ? 'AI 상담' : 'AI advice'}>
      {running ? (
        <p className="ai-wait" role="status" aria-live="polite">
          <i className="spin" aria-hidden="true" />
          {s.busy?.phase === 'check' ? (ko ? '코드 검증에서 나온 문제를 AI가 고치고 있어요' : 'The AI is fixing what code verification found') : ko ? 'AI가 전략 문서를 쓰고 있어요 · 보통 1분 안팎' : 'The AI is writing your strategy · about a minute'} <span className="muted num">{elapsed}s</span>
          <button type="button" className="btn sm" onClick={s.cancel}>
            {ko ? '취소' : 'Cancel'}
          </button>
        </p>
      ) : (
        <>
          <div className="ai-box-row">
            <p>
              <b>{ko ? 'AI 상담' : 'AI advice'}</b>
              <span>{ko ? '내 상황에 맞춘 전략 문서를 AI가 쓰고, 코드가 과목·학점·선수과목을 검증해요.' : 'The AI writes a strategy for your situation; code checks every course, credit and prerequisite.'}</span>
            </p>
            <button
              type="button"
              className="btn primary lg ai-go"
              disabled={!!s.busy || (asked && !sendOk)}
              onClick={() => (sendOk ? void s.runStrategy(s.goalExtra) : setAsked(true))}
            >
              {ko ? 'AI 전략 문서 받기' : 'Get my AI strategy'}
            </button>
          </div>
          {asked && !sendOk ? (
            <div className="ai-consent">
              <p className="muted small">{ko ? '아래 두 가지에 동의하면 시작할 수 있어요.' : 'Agree to both below to start.'}</p>
              <SendConsent lang={s.lang} disabled={!!s.busy} />
            </div>
          ) : null}
        </>
      )}
    </section>
  )
}

function RevisionDock() {
  const s = useStore()
  const ref = useRef<HTMLDivElement>(null)
  // the page keeps a bottom margin as tall as the pinned bar, so the bar never covers content
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const root = el.closest('.app') as HTMLElement | null
    const set = (): void => root?.style.setProperty('--dock-h', `${el.offsetHeight}px`)
    set()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(set)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const { t, lastChange: change } = s
  const [message, setMessage] = useState('')
  // on phones the dock starts as one small button, so it never covers a tenth of the results
  const [phone] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.('(max-width: 760px)').matches)
  const [open, setOpen] = useState(!phone)
  const ko = s.lang === 'ko'
  const [sendOn] = useSendConsent()
  const [storeOn] = useStoreConsent()
  const sendOk = sendOn && storeOn
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!message.trim() || s.busy) return
    void s.sendRevise(message)
    setMessage('')
  }
  if (!open && !change && !s.busy)
    return (
      <div className="dock min" ref={ref}>
        <button type="button" className="btn primary dock-open" onClick={() => setOpen(true)}>
          {ko ? 'AI에게 계획 수정 요청' : 'Ask AI to adjust'}
        </button>
      </div>
    )
  return (
    <div className="dock" ref={ref}>
      <div className="dock-in">
        {s.history.length > 0 ? (
          <details className="chat-history">
            <summary>{t('chat.history')}</summary>
            <ol>
              {s.history.map((entry, i) => (
                <li key={i}>
                  <b>{t(entry.role === 'ai' ? 'chat.ai' : 'chat.you')}</b> {entry.text}
                </li>
              ))}
            </ol>
          </details>
        ) : null}
        {change ? (
          <div className="diff" role="status">
            <span className="tag">
              {t(change.by === 'ai' ? 'diff.ai' : 'diff.me')} · {s.strategies.find((plan) => plan.id === change.strategyId)?.name}
            </span>
            <span className="diff-label">{change.label}</span>
            <span>
              {t('ws.creditTarget')} {change.before.grad ?? '—'} → <b>{change.after.grad ?? '—'}</b>
              {change.before.grad === change.after.grad ? <small> ({t('diff.noGradChange')})</small> : null}
            </span>
            <span>
              {t('diff.credits')} {change.before.credits} → <b>{change.after.credits}</b>
            </span>
            {s.canUndo ? (
              <button className="tbtn undo" disabled={!!s.busy} onClick={s.undo}>
                {t('diff.undo')}
              </button>
            ) : null}
            {change.courses && courseDiffCount(change.courses) > 0 ? (
              <details className="course-diff">
                <summary>{t('diff.courses', { n: courseDiffCount(change.courses) })}</summary>
                <ul>
                  {change.courses.moved.map((c, i) => (
                    <li key={`m${i}`}>
                      <b>{t('diff.moved')}</b> {c.code} <span className="num">{c.from} → {c.to}</span>
                    </li>
                  ))}
                  {change.courses.added.map((c, i) => (
                    <li key={`a${i}`}>
                      <b>{t('diff.added')}</b> {c.code} <span className="num">{c.term}</span>
                    </li>
                  ))}
                  {change.courses.removed.map((c, i) => (
                    <li key={`r${i}`}>
                      <b>{t('diff.removed')}</b> {c.code} <span className="num">{c.term}</span>
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </div>
        ) : null}
        {phone && !s.busy ? (
          <button type="button" className="tbtn dock-fold" onClick={() => setOpen(false)}>
            {ko ? '접기' : 'Hide'}
          </button>
        ) : null}
        {sendOk ? null : <SendConsent lang={s.lang} disabled={!!s.busy} compact />}
        <form className="ask" onSubmit={submit}>
          <input value={message} onChange={(e) => setMessage(e.target.value)} maxLength={1500} aria-label={t('chat.placeholder')} placeholder={t('chat.placeholder')} disabled={!!s.busy} />
          {s.busy?.kind === 'revise' ? (
            <button type="button" className="cancel" onClick={s.cancel}>
              {t('goal.cancel')}
            </button>
          ) : (
            <button aria-label={t('chat.send')} title={t('chat.send')} disabled={!!s.busy || !message.trim() || !sendOk}>
              <IconSend />
            </button>
          )}
        </form>
        {s.busy ? (
          <span className="sr" role="status">
            {t(s.busy.kind === 'revise' ? 'chat.busy' : 'goal.phase.wait')}
          </span>
        ) : null}
      </div>
    </div>
  )
}
