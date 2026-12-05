import { useState } from 'react'
import type { FormEvent } from 'react'
import { resolveProgram } from '../../ai/knowledge'
import { computeStanding } from '../../lib/engine'
import { addNextSemester, startTermFor } from '../plan'
import { useStore } from '../store'
import { Brand, ErrorBanner, Utility } from './Chrome'
import { Compare } from './Compare'
import { FindingList } from './Findings'
import { BASES, IconSend, Source, Sq } from './Glyphs'
import { RingFor } from './ProfileCheck'
import { TermPlan } from './TermPlan'

export function Workspace() {
  const s = useStore()
  const { t, profile } = s
  if (!profile) return null
  const strategy = s.strategies.find((plan) => plan.id === s.selectedId)
  const evaluation = strategy ? s.evals.get(strategy.id) : undefined
  const name = resolveProgram(profile.student)?.name ?? profile.student.majors[0] ?? profile.student.program[0] ?? t('prof.major')
  const gpa = computeStanding(profile.attempts).gpa
  const findings = [...s.localFindings, ...(s.analysis?.findings ?? [])]
    .sort((a, b) => ['high', 'medium', 'low'].indexOf(a.severity) - ['high', 'medium', 'low'].indexOf(b.severity))
  const rec = s.strategies.find((plan) => plan.id === s.analysis?.recommendedId && !s.evals.get(plan.id)?.errors && s.evals.get(plan.id)?.gradTerm)
  const headline = evaluation?.errors ? t('ws.draftIssues', { n: evaluation.errors }) : evaluation?.gradTerm ? t('ws.creditTerm', { term: evaluation.gradTerm }) :
    evaluation?.shortfall ? t('ws.creditShort', { n: evaluation.shortfall }) :
      evaluation?.validation.upperShortfall ? t('ws.upperShort', { n: evaluation.validation.upperShortfall }) : t('ws.creditUnknown')

  return <div className="app">
    <aside className="side" aria-label={t('goal.profile')}>
      <Brand onClick={() => s.go('landing')} />
      <div className="prof">
        <RingFor profile={profile} label={t('prof.credits')} />
        <div><strong>{name}</strong><p className="muted num">Mason Korea{gpa === null ? '' : ` · GPA ${gpa.toFixed(2)}`}</p></div>
      </div>
      {s.isSample ? <span className="sample-tag">{t('prof.sample')}</span> : null}
      {s.goal ? <details className="ask-note"><summary>{t('ws.goalNote')}</summary><p>{s.goal}</p></details> : null}
      <div className="side-actions">
        <button className="link" disabled={!!s.busy} onClick={() => s.go('profile')}>{t('goal.profile')}</button>
        <button className="link" disabled={!!s.busy} onClick={() => s.go('goal')}>{t('ws.editGoal')}</button>
      </div>
    </aside>

    <main className="main">
      <div className="ws-util"><Utility /></div>
      {s.error ? <ErrorBanner text={t(s.error.scope === 'revise' && s.error.kind !== 'quota' ? 'err.revise' : `err.${s.error.kind === 'aborted' ? 'unavailable' : s.error.kind}`)}
        onRetry={s.error.scope === 'analyze' && s.goal && !s.busy ? () => void s.runAnalyze(s.goal) : undefined}
        retryLabel={t('err.retry')} onClose={s.dismissError} closeLabel={t('err.dismiss')} /> : null}
      <header className="top">
        {s.analysis?.understanding ? <p className="understanding">{s.analysis.understanding}</p> : null}
        <h1 className="h1" aria-live="polite">{headline}</h1>
        {rec && s.analysis?.recommendWhy ? <details className="recommend"><summary>{t('ws.recommended')} · {rec.name}</summary><p>{s.analysis.recommendWhy}</p></details> : null}
        <p className="validation-note">{t('ws.validated')}</p>
      </header>

      {strategy ? <>
        <section aria-label={t('ws.compare')}>
          <div className="key">
            <span><Sq kind="study" />{t('kind.study')}</span><span><Sq kind="leave" />{t('kind.leave')}</span>
            <span><Sq kind="summer" />{t('kind.summer')}</span><span><Sq kind="study" fx />{t('kind.fx')}</span>
            <span><Sq kind="study" fx grad />{t('ws.creditTarget')}</span>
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
            <p className="edit-guide">{s.lang === 'ko' ? '위에서 전략을 선택하고, 아래 학기를 눌러 과목을 수정하세요.' : 'Choose a strategy above, then open a term below to edit courses.'}</p>
            <TermPlan key={strategy.id} strategy={strategy} />
            <button className="btn sm" disabled={!!s.busy} onClick={() => s.edit(strategy.id, (plan) => addNextSemester(plan, startTermFor(profile)), t('ws.addTerm'))}>{t('ws.addTerm')}</button>
          </section>
          <section className="fcol">
            <h2 className="h2">{t('ws.checks')}</h2>
            {findings.length ? <FindingList items={findings} t={t} max={3} /> : <p className="muted">{t('ws.none')}</p>}
            {findings.length > 3 ? <details className="extra-findings"><summary>{t('ws.moreFindings')}</summary><FindingList items={findings.slice(3)} t={t} max={findings.length} /></details> : null}
            {[['ws.actions', s.analysis?.nextActions], ['ws.questions', s.analysis?.advisorQuestions]].map(([key, items]) => Array.isArray(items) && items.length ? (
              <details className="next-steps" key={String(key)}><summary>{t(key as 'ws.actions' | 'ws.questions')}</summary>
                <ul>{items.map((item, i) => <li key={i}>{item}</li>)}</ul>
              </details>
            ) : null)}
          </section>
        </div>
        <div className="legend" aria-label={t('basis.legend')}>{BASES.map((basis) => <span className="lg" key={basis}><Source basis={basis} t={t} />{t(`basis.${basis}`)}</span>)}</div>
      </> : <p>{t('ws.noStrategies')}</p>}
    </main>
    {strategy ? <RevisionDock /> : null}
  </div>
}

function RevisionDock() {
  const s = useStore()
  const { t, lastChange: change } = s
  const [message, setMessage] = useState('')
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!message.trim() || s.busy) return
    void s.sendRevise(message)
    setMessage('')
  }
  return <div className="dock">
    <div className="dock-in">
      {s.history.length > 0 ? <details className="chat-history">
        <summary>{t('chat.history')}</summary>
        <ol>{s.history.map((entry, i) => <li key={i}><b>{t(entry.role === 'ai' ? 'chat.ai' : 'chat.you')}</b> {entry.text}</li>)}</ol>
      </details> : null}
      {change ? <div className="diff" role="status">
        <span className="tag">{t(change.by === 'ai' ? 'diff.ai' : 'diff.me')} · {s.strategies.find((plan) => plan.id === change.strategyId)?.name}</span>
        <span className="diff-label">{change.label}</span>
        <span>{t('ws.creditTarget')} {change.before.grad ?? '—'} → <b>{change.after.grad ?? '—'}</b></span>
        <span>{t('diff.credits')} {change.before.credits} → <b>{change.after.credits}</b></span>
        {s.canUndo ? <button className="undo" disabled={!!s.busy} onClick={s.undo}>{t('diff.undo')}</button> : null}
      </div> : null}
      <form className="ask" onSubmit={submit}>
        <input value={message} onChange={(e) => setMessage(e.target.value)} maxLength={1500} aria-label={t('chat.placeholder')} placeholder={t('chat.placeholder')} disabled={!!s.busy} />
        {s.busy?.kind === 'revise' ? <button type="button" className="cancel" onClick={s.cancel}>{t('goal.cancel')}</button> :
          <button aria-label={t('chat.send')} title={t('chat.send')} disabled={!!s.busy || !message.trim()}><IconSend /></button>}
      </form>
      {s.busy ? <span className="sr" role="status">{t(s.busy.kind === 'revise' ? 'chat.busy' : 'goal.phase.wait')}</span> : null}
    </div>
  </div>
}
