import type { KeyboardEvent } from 'react'
import { parseTerm } from '../../lib/terms'
import type { TFn } from '../i18n'
import type { Strategy, Semester } from '../model'
import { buildCards, tradeoffLine } from '../compare'
import { costSignalsOf } from '../../plan/costAndBackup'
import { semestersBetween, shortYear, slotRange } from '../plan'
import type { Evaluated } from '../plan'
import { IconCheck, IconWarn, Source, Sq } from './Glyphs'

export const isFairfax = (m: Semester): boolean => /fairfax/i.test(m.campus ?? '') && m.kind === 'study'
export const sqKind = (m: Semester | undefined): 'study' | 'leave' | 'summer' | 'none' =>
  !m ? 'none' : m.kind === 'leave' || m.kind === 'intern' ? 'leave' : m.kind === 'summer' ? 'summer' : 'study'

export function delayLabel(delay: number | null, t: TFn): { text: string; good: boolean } {
  if (delay === null) return { text: '—', good: false }
  if (delay === 0) return { text: t('ws.noDelay'), good: true }
  const fixSingular = (s: string, n: number) => (n === 1 ? s.replace(/\b1 terms\b/g, '1 term') : s)
  if (delay > 0) return { text: fixSingular(t('ws.delay', { n: delay }), delay), good: false }
  return { text: fixSingular(t('ws.early', { n: -delay }), -delay), good: true }
}

export function Compare({
  strategies,
  evals,
  baselineGrad,
  selectedId,
  recommendedId,
  onSelect,
  t,
  nameOf,
}: {
  strategies: Strategy[]
  evals: Map<string, Evaluated>
  baselineGrad: string | null
  selectedId: string | null
  recommendedId?: string
  onSelect: (id: string) => void
  t: TFn
  nameOf: (s: Strategy) => string
}) {
  const grads = strategies.map((s) => evals.get(s.id)?.gradTerm ?? null)
  const slots = slotRange(strategies, grads)
  const years: { label: string; n: number }[] = []
  for (const sl of slots) {
    const y = parseTerm(sl)?.year
    const label = shortYear(sl)
    const last = years[years.length - 1]
    if (last && last.label === label && y !== undefined) last.n++
    else years.push({ label, n: 1 })
  }
  const n = Math.max(1, slots.length)
  const cards = buildCards(strategies, evals, t)
  const trade = tradeoffLine(strategies, evals, t)
  const costLang = t('nav.lang') === 'EN' ? 'ko' : 'en'

  const moveSelection = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    const next = (index + step + strategies.length) % strategies.length
    const option = strategies[next]
    if (!option) return
    onSelect(option.id)
    event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus()
  }
  return (
    <>
    {trade ? <p className="tradeoff">{trade}</p> : null}
    <div className="cmp" role="radiogroup" aria-label={t('ws.pick')} style={{ ['--cols' as string]: strategies.length }}>
      {strategies.map((s, idx) => {
        const ev = evals.get(s.id)
        const letter = String.fromCharCode(65 + idx)
        const sel = s.id === selectedId
        const rec = s.id === recommendedId
        const grad = ev?.gradTerm ?? null
        const delay = grad && baselineGrad ? semestersBetween(baselineGrad, grad) : null
        const dl = delayLabel(delay, t)
        const [season, year] = (grad ?? '').split(' ')
        const card = cards[idx]
        const risk = card?.ownRisk
        const twin = card?.twinOf !== undefined ? strategies[card.twinOf] : undefined
        const issueCount = (ev?.errors ?? 0) + (ev?.warnings ?? 0)
        const claimDiffers = !!(s.graduationTermClaim && grad && s.origin === 'ai' && parseTerm(s.graduationTermClaim) && s.graduationTermClaim !== grad)
        const label = `${letter} ${nameOf(s)}, ${grad ? `${t('ws.creditTarget')} ${grad}` : t('ws.noGrad')}, ${dl.text}`
        return (
          <button key={s.id} type="button" className="col" role="radio" aria-checked={sel} aria-label={label} tabIndex={sel ? 0 : -1} onKeyDown={(event) => moveSelection(event, idx)} onClick={() => onSelect(s.id)}>
            <span className="c-head">
              <i>{letter}</i>
              <span className="c-name">{nameOf(s)}</span>
              {rec ? <span className="rec">{t('ws.recommended')}</span> : null}
            </span>
            <span className="choose-hint">{sel ? t('ws.selected') : t('ws.pick')}</span>
            <span className="c-grad">
              <b className="num">
                {grad ? (
                  <>
                    {season} <span className="yr">{year}</span>
                  </>
                ) : (
                  '—'
                )}
              </b>
              <span className={grad && dl.good ? 'ok' : grad ? 'late' : 'late'} title={grad ? t('ws.delayHint') : undefined}>
                {grad && dl.good ? <IconCheck size={13} /> : null}
                {grad ? dl.text : ev ? `${ev.shortfall ? t('ws.short', { n: ev.shortfall }) : ev.validation.upperShortfall ? t('ws.upperShort', { n: ev.validation.upperShortfall }) : t('ws.creditUnknown')}` : ''}
              </span>
              {claimDiffers ? (
                <span className="claim" title={t('ws.claimDiff', { term: s.graduationTermClaim ?? '' })}>
                  <IconWarn size={12} />
                  <span className="sr">{t('ws.claimDiff', { term: s.graduationTermClaim ?? '' })}</span>
                </span>
              ) : null}
            </span>
            <span className="strip-wrap">
              <span className="strip" style={{ ['--n' as string]: n }} aria-hidden="true">
                {slots.map((term) => {
                  const m = s.semesters.find((x) => x.term === term)
                  return <Sq key={term} kind={sqKind(m)} fx={m ? isFairfax(m) : false} grad={term === grad} title={`${term} · ${m ? t(`kind.${m.kind}` as 'kind.study') : t('kind.none')}`} />
                })}
              </span>
              <span className="yrs" style={{ ['--n' as string]: n }} aria-hidden="true">
                {years.map((y, i) => (
                  <span key={i} style={{ gridColumn: `span ${y.n}` }}>
                    {y.label}
                  </span>
                ))}
              </span>
            </span>
            <span className="meter">
              <span>{t('ws.load')}</span>
              <span className="dots" role="img" aria-label={`${t('ws.load')} ${ev?.load ?? 0}/5`} title={t('ws.loadHint', { n: ev?.peak ?? 0 })}>
                {[1, 2, 3, 4, 5].map((k) => (
                  <i key={k} className={k <= (ev?.load ?? 0) ? 'on' : ''} />
                ))}
              </span>
            </span>
            {card ? (
              <span className="facts">
                {card.facts.map((f) => (
                  <span key={f.key} className={f.differs ? 'd' : ''}>{f.text}</span>
                ))}
              </span>
            ) : null}
            {(() => {
              const cost = costSignalsOf(s.semesters, costLang)
              return cost.hasFlags ? (
                <span className="cost-tags">
                  {cost.tags.map((tag) => (
                    <span key={tag} className="cost-tag">{tag}</span>
                  ))}
                </span>
              ) : null
            })()}
            {twin ? <span className="twin">{t('cmp.dup', { name: `${String.fromCharCode(65 + (card?.twinOf ?? 0))} ${nameOf(twin)}` })}</span> : null}
            <span className="risk">
              <IconWarn />
              <span>
                {issueCount ? <span className="issues">{t('ws.issues', { n: issueCount })}</span> : null}
                {risk ? (
                  <span className="own">
                    {risk.text}
                    <span className="s">
                      <Source basis={risk.basis} t={t} />
                    </span>
                  </span>
                ) : card?.firstDifference ? (
                  <span className="own">{t('cmp.diffHere')}: {card.firstDifference}</span>
                ) : !issueCount ? (
                  t('ws.noRisk')
                ) : null}
              </span>
            </span>
          </button>
        )
      })}
    </div>
    </>
  )
}
