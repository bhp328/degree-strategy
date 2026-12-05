import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { TopBar } from './Chrome'
import { FindingList } from './Findings'

const EXAMPLES = ['next', 'retake', 'military', 'fairfax', 'intern', 'career'] as const

function useElapsed(startedAt: number | undefined): number {
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!startedAt) return
    const tick = (): void => setN(Math.floor((Date.now() - startedAt) / 1000))
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [startedAt])
  return n
}

export function GoalStep() {
  const s = useStore()
  const { t } = s
  const [text, setText] = useState(s.goal)
  const [empty, setEmpty] = useState(false)
  const running = s.busy?.kind === 'analyze'
  const elapsed = useElapsed(running ? s.busy?.startedAt : undefined)

  const submit = (): void => {
    if (!text.trim()) {
      setEmpty(true)
      return
    }
    setEmpty(false)
    void s.runAnalyze(text.trim())
  }
  const phases = ['prepare', 'wait', 'check'] as const
  const phaseIdx = s.busy ? phases.indexOf(s.busy.phase as (typeof phases)[number]) : -1

  return (
    <div className="page">
      <TopBar onBrand={() => s.go('landing')} />
      <main className="wrap goal">
        <div className="top">
          <h1 className="h1">{t('goal.title')}</h1>
        </div>
        <textarea
          className="goal-text"
          rows={5}
          value={text}
          maxLength={1500}
          disabled={running}
          placeholder={t('goal.placeholder')}
          aria-label={t('goal.title')}
          aria-invalid={empty}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit()
          }}
        />
        {empty ? <p className="field-err" role="alert">{t('goal.empty')}</p> : null}
        <div className="chips" role="group" aria-label={t('goal.chips')}>
          {EXAMPLES.map((k) => (
            <button key={k} type="button" className="chip" disabled={running} onClick={() => setText(t(`ex.${k}.full` as 'ex.next.full'))}>
              {t(`ex.${k}` as 'ex.next')}
            </button>
          ))}
        </div>

        <p className="validation-note">{t('goal.dataSharing')}</p>

        {running ? (
          <div className="progress" role="status" aria-live="polite">
            <ol>
              {phases.map((p, i) => (
                <li key={p} className={i < phaseIdx ? 'done' : i === phaseIdx ? 'now' : ''}>
                  <i aria-hidden="true" />
                  {t(`goal.phase.${p}` as 'goal.phase.wait')}
                  {i === phaseIdx && p === 'wait' ? <span className="muted num"> — {t('goal.wait', { n: elapsed })}</span> : null}
                </li>
              ))}
            </ol>
            <button type="button" className="btn" onClick={s.cancel}>
              {t('goal.cancel')}
            </button>
          </div>
        ) : (
          <div className="row-actions">
            <button type="button" className="btn primary lg" onClick={submit}>
              {t('goal.go')}
            </button>
            <button type="button" className="link" onClick={() => s.showBaseline(text.trim())}>
              {t('goal.noAi')}
            </button>
            <span className="grow" />
            <button type="button" className="link" onClick={() => s.go('profile')}>
              {t('goal.profile')}
            </button>
          </div>
        )}

        <section className="instant" aria-label={t('goal.instant')}>
          <h2 className="h2">{t('goal.instant')}</h2>
          {s.localFindings.length === 0 ? <p className="muted pad">{t('goal.instantNone')}</p> : <FindingList items={s.localFindings} t={t} max={6} />}
        </section>
      </main>
    </div>
  )
}
