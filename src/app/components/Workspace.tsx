import { useLayoutEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { resolveProgram } from '../../ai/knowledge'
import { computeStanding } from '../../lib/engine'
import { courseDiffCount } from '../../ai/diff'
import { orderFindings } from '../findingOrder'
import { addNextSemester, startTermFor, undecidedCredits } from '../plan'
import { useStore } from '../store'
import { Brand, ErrorBanner, StepBar, Utility } from './Chrome'
import { Compare } from './Compare'
import { FindingList } from './Findings'
import { BASES, IconSend, Source, Sq } from './Glyphs'
import { headlineFor } from '../headline'
import { ConsentPrompt, SendConsent } from './PrivacyNotice'
import { useSendConsent, useStoreConsent } from '../consent'
import { FeedbackForm } from './Feedback'
import { PrintButton, PrintSheet } from './PrintSheet'
import { RingFor } from './ProfileCheck'
import { TermPlan } from './TermPlan'
import { HelpLinks } from './HelpLinks'
import { fastest, regularTermsLater } from '../planStrip'
import { backupPlanFor } from '../../plan/costAndBackup'
import { MajorNotice } from './MajorNotice'
import { LINKS } from '../help'

export function Workspace() {
  const s = useStore()
  const { t, profile } = s
  if (!profile) return null
  const strategy = s.strategies.find((plan) => plan.id === s.selectedId)
  const evaluation = strategy ? s.evals.get(strategy.id) : undefined
  const name = resolveProgram(profile.student)?.name ?? profile.student.majors[0] ?? profile.student.program[0] ?? t('prof.major')
  const standing = computeStanding(profile.attempts)
  const gpa = standing.gpa
  const findings = orderFindings([...s.localFindings, ...(s.analysis?.findings ?? [])])
  const rec = s.strategies.find((plan) => plan.id === s.analysis?.recommendedId && !s.evals.get(plan.id)?.errors && s.evals.get(plan.id)?.gradTerm)
  const undecided = strategy ? undecidedCredits(strategy) : 0
  const backup = strategy ? backupPlanFor(strategy, profile, s.prereqs, s.lang) : null
  const graded = s.strategies.flatMap((plan) => {
    const g = s.evals.get(plan.id)?.gradTerm
    return g ? [{ plan, graduationTerm: g }] : []
  })
  const quickest = fastest(graded)
  const behind = quickest && evaluation?.gradTerm && quickest.plan.id !== strategy?.id ? regularTermsLater(quickest.graduationTerm, evaluation.gradTerm) : 0
  const lost = behind > 0 && quickest ? (s.lang === 'ko' ? `이 계획대로면 "${quickest.plan.name}"보다 ${behind}학기 늦게 졸업해요 (${quickest.graduationTerm} → ${evaluation?.gradTerm}).` : `With this plan you graduate ${behind} semester${behind > 1 ? 's' : ''} later than "${quickest.plan.name}" (${quickest.graduationTerm} → ${evaluation?.gradTerm}).`) : ''
  const headline = headlineFor(evaluation ? { errors: evaluation.errors, gradTerm: evaluation.gradTerm, shortfall: evaluation.shortfall, upperShortfall: evaluation.validation.upperShortfall } : undefined, t)

  return <div className="app">
    <aside className="side" aria-label={t('goal.profile')}>
      <Brand onClick={() => s.go('landing')} />
      <div className="prof">
        <RingFor profile={profile} t={t} />
        <div>
          <strong>{name}</strong>
          <p className="muted num">Mason Korea{gpa === null ? '' : ` · GPA ${gpa.toFixed(2)}`}</p>
          {standing.inProgressCredits > 0 ? <p className="muted num side-ip">{s.lang === 'ko' ? `수강 중 +${standing.inProgressCredits}학점` : `+${standing.inProgressCredits} cr in progress`}</p> : null}
        </div>
      </div>
      {s.isSample ? <span className="sample-tag">{t('prof.sample')}</span> : null}
      <MajorNotice compact />
      {s.goal ? <details className="ask-note"><summary>{t('ws.goalNote')}</summary><p>{s.goal}</p></details> : null}
      <div className="side-actions">
        <button className="tbtn" disabled={!!s.busy} onClick={() => s.go('profile')}>{t('goal.profile')}</button>
        <button className="tbtn" disabled={!!s.busy} onClick={() => s.go('goal')}>{t('ws.editGoal')}</button>
      </div>
    </aside>

    <main className="main">
      <div className="ws-util"><Utility /></div>
      {s.error ? <ErrorBanner text={t(s.error.scope === 'revise' && s.error.kind !== 'quota' ? 'err.revise' : `err.${s.error.kind === 'aborted' ? 'unavailable' : s.error.kind}`)}
        onRetry={s.error.scope === 'analyze' && s.goal && !s.busy ? () => void s.runAdvise(s.goalExtra) : undefined}
        retryLabel={t('err.retry')} onClose={s.dismissError} closeLabel={t('err.dismiss')} /> : null}
      {s.error ? <ConsentPrompt lang={s.lang} disabled={!!s.busy} onContinue={() => { const last = [...s.history].reverse().find((m) => m.role === 'user'); s.dismissError(); if (s.error?.scope === 'revise' && last) void s.sendRevise(last.text); else void s.runAdvise(s.goalExtra) }} /> : null}
      <header className="top">
        <StepBar at={3} />
        <h1 className="h1" aria-live="polite">{headline}</h1>
        {lost ? <p className="loss">{lost}</p> : null}
        {rec && s.analysis?.recommendWhy ? <details className="recommend"><summary>{t('ws.recommended')} · {rec.name}</summary><p>{s.analysis.recommendWhy}</p></details> : null}
        <p className="validation-note">{t('ws.validated')}</p>
        {undecided > 0 ? <p className="undecided">{t('ws.codeFillLine', { n: undecided })}</p> : null}
        {s.analysis?.understanding ? <details className="understood"><summary>{t('ws.understood')}</summary><p>{s.analysis.understanding}</p></details> : null}
      </header>

      {strategy ? <>
        <section aria-label={t('ws.compare')}>
          <div className="key">
            <span><Sq kind="study" />{s.lang === 'ko' ? '송도 학기' : 'Songdo term'}</span>
            <span><Sq kind="study" fx />{s.lang === 'ko' ? 'Fairfax 학기' : 'Fairfax term'}</span>
            <span><Sq kind="summer" />{s.lang === 'ko' ? '여름' : 'Summer'}</span>
            <span><Sq kind="leave" />{t('kind.leave')}</span>
            <span><Sq kind="study" fx grad />{t('ws.creditTarget')}</span>
            <span className="key-base">{s.lang === 'ko' ? '비교 기준: 기본 15학점·무휴학' : 'vs. 15 cr/term baseline, no breaks'}</span>
          </div>
          <Compare strategies={s.strategies} evals={s.evals} baselineGrad={s.baselineEval?.gradTerm ?? null} selectedId={strategy.id}
            recommendedId={rec?.id} onSelect={s.select} t={t} nameOf={(plan) => plan.name} />
        </section>
        <div className="lower">
          <section aria-label={t('ws.plan')}>
            <h2 className="h2">{t('ws.plan')} <small>{strategy.name}</small></h2>
            {strategy.thesis || strategy.pros.length || strategy.cons.length ? <details className="tradeoffs">
              <summary>{t('ws.tradeoffs')}</summary>
              {strategy.thesis ? <p>{strategy.thesis}</p> : null}
              <ul>{[...strategy.pros, ...strategy.cons, ...strategy.risks].map((claim, i) => <li key={i}>{claim.text} <Source basis={claim.basis} t={t} /></li>)}</ul>
            </details> : null}
            <p className="edit-guide">{s.lang === 'ko' ? '여기는 시나리오 비교용이에요. 고른 계획은 ' : 'This is for comparing scenarios. Move the plan you pick to '}<a href={LINKS.planner} target="_blank" rel="noopener noreferrer">Stellic Planner</a>{s.lang === 'ko' ? '에 옮겨 advisor와 확인하세요.' : ' and confirm it with your advisor.'}</p>
            <TermPlan key={strategy.id} strategy={strategy} />
            <button className="btn sm" disabled={!!s.busy} onClick={() => s.edit(strategy.id, (plan) => addNextSemester(plan, startTermFor(profile)), t('ws.addTerm'))}>{t('ws.addTerm')}</button>
          </section>
          <section className="fcol">
            <h2 className="h2">{t('ws.checks')}</h2>
            {findings.length ? <FindingList items={findings} t={t} max={3} /> : <p className="muted">{t('ws.none')}</p>}
            <HelpLinks />
            {findings.length > 3 ? <details className="extra-findings"><summary>{t('ws.moreFindings')}</summary><FindingList items={findings.slice(3)} t={t} max={findings.length} /></details> : null}
            {[['ws.actions', s.analysis?.nextActions], ['ws.questions', s.analysis?.advisorQuestions]].map(([key, items]) => Array.isArray(items) && items.length ? (
              <details className="next-steps" key={String(key)}><summary>{t(key as 'ws.actions' | 'ws.questions')}</summary>
                <ul>{items.map((item, i) => <li key={i}>{item}</li>)}</ul>
              </details>
            ) : null)}
            {backup && backup.term ? (
              <details className="next-steps backup-plan">
                <summary>{s.lang === 'ko' ? `수강신청 마감·대기 시 대응 (${backup.term} Plan B)` : `If a class is full (${backup.term} Plan B)`}</summary>
                <div className="bp-body">
                  {backup.bottlenecks.length > 0 ? (
                    <p className="bp-line">
                      <b>{s.lang === 'ko' ? '먼저 잡을 과목(선수 병목): ' : 'Lock in first (prereq bottlenecks): '}</b>
                      {backup.bottlenecks.map((b) => `${b.code} (→ ${b.unlocks.slice(0, 2).join(', ')})`).join(' · ')}
                    </p>
                  ) : null}
                  <p className="bp-line">
                    <b>{s.lang === 'ko' ? '대체 과목 후보: ' : 'Backup swaps: '}</b>
                    {backup.backups.map((b) => `${b.code} (${b.reason})`).join(' / ')}
                  </p>
                  <ul>{backup.checklist.map((item, i) => <li key={i}>{item}</li>)}</ul>
                </div>
              </details>
            ) : null}
          </section>
        </div>
        <div className="legend" aria-label={t('basis.legend')}>{BASES.map((basis) => <span className="lg" key={basis}><Source basis={basis} t={t} />{t(`basis.${basis}`)}</span>)}</div>
        <div className="ws-end">
          <section className="ws-feedback" aria-label={s.lang === 'ko' ? '의견' : 'Feedback'}>
            <FeedbackForm allowCase id="fb-result" />
          </section>
          <div className="ws-print"><PrintButton lang={s.lang} /></div>
        </div>
      </> : <p>{t('ws.noStrategies')}</p>}
    </main>
    {strategy ? <RevisionDock /> : null}
    {strategy ? <PrintSheet profile={profile} strategy={strategy} evaluation={evaluation} analysis={s.analysis} findings={findings} lang={s.lang} /> : null}
  </div>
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
  const [sendOn] = useSendConsent()
  const [storeOn] = useStoreConsent()
  const sendOk = sendOn && storeOn
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!message.trim() || s.busy) return
    void s.sendRevise(message)
    setMessage('')
  }
  return <div className="dock" ref={ref}>
    <div className="dock-in">
      {s.history.length > 0 ? <details className="chat-history">
        <summary>{t('chat.history')}</summary>
        <ol>{s.history.map((entry, i) => <li key={i}><b>{t(entry.role === 'ai' ? 'chat.ai' : 'chat.you')}</b> {entry.text}</li>)}</ol>
      </details> : null}
      {change ? <div className="diff" role="status">
        <span className="tag">{t(change.by === 'ai' ? 'diff.ai' : 'diff.me')} · {s.strategies.find((plan) => plan.id === change.strategyId)?.name}</span>
        <span className="diff-label">{change.label}</span>
        <span>{t('ws.creditTarget')} {change.before.grad ?? '—'} → <b>{change.after.grad ?? '—'}</b>{change.before.grad === change.after.grad ? <small> ({t('diff.noGradChange')})</small> : null}</span>
        <span>{t('diff.credits')} {change.before.credits} → <b>{change.after.credits}</b></span>
        {s.canUndo ? <button className="tbtn undo" disabled={!!s.busy} onClick={s.undo}>{t('diff.undo')}</button> : null}
        {change.courses && courseDiffCount(change.courses) > 0 ? <details className="course-diff">
          <summary>{t('diff.courses', { n: courseDiffCount(change.courses) })}</summary>
          <ul>
            {change.courses.moved.map((c, i) => <li key={`m${i}`}><b>{t('diff.moved')}</b> {c.code} <span className="num">{c.from} → {c.to}</span></li>)}
            {change.courses.added.map((c, i) => <li key={`a${i}`}><b>{t('diff.added')}</b> {c.code} <span className="num">{c.term}</span></li>)}
            {change.courses.removed.map((c, i) => <li key={`r${i}`}><b>{t('diff.removed')}</b> {c.code} <span className="num">{c.term}</span></li>)}
          </ul>
        </details> : null}
      </div> : null}
      {sendOk ? null : <SendConsent lang={s.lang} disabled={!!s.busy} compact />}
      <form className="ask" onSubmit={submit}>
        <input value={message} onChange={(e) => setMessage(e.target.value)} maxLength={1500} aria-label={t('chat.placeholder')} placeholder={t('chat.placeholder')} disabled={!!s.busy} />
        {s.busy?.kind === 'revise' ? <button type="button" className="cancel" onClick={s.cancel}>{t('goal.cancel')}</button> :
          <button aria-label={t('chat.send')} title={t('chat.send')} disabled={!!s.busy || !message.trim() || !sendOk}><IconSend /></button>}
      </form>
      {s.busy ? <span className="sr" role="status">{t(s.busy.kind === 'revise' ? 'chat.busy' : 'goal.phase.wait')}</span> : null}
    </div>
  </div>
}
