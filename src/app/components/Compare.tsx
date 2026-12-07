import { useState } from 'react'
import type { KeyboardEvent } from 'react'
import { parseTerm } from '../../lib/terms'
import type { TFn } from '../i18n'
import type { Strategy, Semester } from '../model'
import { buildCards, tradeoffLine } from '../compare'
import { costSignalsOf } from '../../plan/costAndBackup'
import { fastest, gradOrdinal, ordinalLabel, regularTermsLater } from '../planStrip'
import type { Evaluated } from '../plan'
import { IconCheck, IconWarn } from './Glyphs'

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
  doneTerms,
  selectedId,
  recommendedId,
  onSelect,
  t,
  nameOf,
}: {
  strategies: Strategy[]
  evals: Map<string, Evaluated>
  doneTerms: number
  selectedId: string | null
  recommendedId?: string
  onSelect: (id: string) => void
  t: TFn
  nameOf: (s: Strategy) => string
}) {
  const cards = buildCards(strategies, evals, t)
  const trade = tradeoffLine(strategies, evals, t)
  const ko = t('nav.lang') === 'EN'
  const costLang = ko ? 'ko' : 'en'
  // one reference for every "N학기 늦어요": the earliest-graduating plan, same rule as the headline (regularTermsLater)
  const graded = strategies.flatMap((s, i) => {
    const g = evals.get(s.id)?.gradTerm
    return g ? [{ s, i, graduationTerm: g }] : []
  })
  const ref = fastest(graded)
  // show at most 3 cards (fastest, recommended, the one on screen, then plan order); the rest fold away
  const [showAll, setShowAll] = useState(false)
  const keep = new Set([ref?.s.id, recommendedId, selectedId].filter((x): x is string => !!x))
  for (const x of strategies) if (keep.size < 3) keep.add(x.id)
  const visible = showAll ? strategies : strategies.filter((x) => keep.has(x.id))
  const hidden = strategies.length - visible.length

  const moveSelection = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    const next = (index + step + visible.length) % visible.length
    const option = visible[next]
    if (!option) return
    onSelect(option.id)
    event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus()
  }

  const colMod = visible.length === 1 ? ' one' : visible.length === 2 ? ' two' : visible.length >= 4 ? ' four' : ''

  return (
    <>
      {trade ? <p className="tradeoff">{trade}</p> : null}
      {ref && graded.length > 1 ? <p className="delay-base muted">{t('ws.delayBase', { name: `${String.fromCharCode(65 + ref.i)} ${nameOf(ref.s)}`, term: ref.graduationTerm })}</p> : null}
      <div className={`cmp${colMod}`} role="radiogroup" aria-label={t('ws.pick')} style={{ ['--cols' as string]: visible.length }}>
        {visible.map((s, vi) => {
          const idx = strategies.indexOf(s)
          const ev = evals.get(s.id)
          const letter = String.fromCharCode(65 + idx)
          const sel = s.id === selectedId
          const rec = s.id === recommendedId
          const grad = ev?.gradTerm ?? null
          const delay = grad && ref ? regularTermsLater(ref.graduationTerm, grad) : null
          const dl = delayLabel(delay, t)
          const card = cards[idx]
          const risk = card?.ownRisk
          const twin = card?.twinOf !== undefined ? strategies[card.twinOf] : undefined
          const issueCount = (ev?.errors ?? 0) + (ev?.warnings ?? 0)
          const claimDiffers = !!(s.graduationTermClaim && grad && s.origin === 'ai' && parseTerm(s.graduationTermClaim) && s.graduationTermClaim !== grad)
          const ord = gradOrdinal(s.semesters, doneTerms)
          const summers = s.semesters.filter((m) => m.kind === 'summer' && m.courses.length > 0).length
          const cost = costSignalsOf(s.semesters, costLang)
          const label = `${letter} ${nameOf(s)}, ${grad ? `${t('ws.creditTarget')} ${grad}` : t('ws.noGrad')}, ${dl.text}`

          const compactSummary = card
            ? ko
              ? `${ordinalLabel(ord, 'ko').split(' · ')[0]} 졸업 · ${summers ? `여름 ${summers}회` : '여름 없음'} · 최대 ${card.shape.peak}학점`
              : `graduate in semester ${ord} · ${summers ? `${summers} summer` : 'no summer'} · max ${card.shape.peak} cr`
            : ''

          const footerText = twin
            ? t('cmp.dup', { name: `${String.fromCharCode(65 + (card?.twinOf ?? 0))} ${nameOf(twin)}` })
            : risk
              ? risk.text
              : card?.firstDifference ?? (!issueCount ? t('ws.noRisk') : '')

          return (
            <button
              key={s.id}
              type="button"
              className="col tab"
              role="radio"
              aria-checked={sel}
              aria-label={label}
              tabIndex={sel ? 0 : -1}
              onKeyDown={(event) => moveSelection(event, vi)}
              onClick={() => onSelect(s.id)}
            >
              {/* Chunk 1: Title & Recommendation */}
              <span className="c-head">
                <i>{letter}</i>
                <span className="c-name">{nameOf(s)}</span>
                {rec ? <span className="rec">{t('ws.recommended')}</span> : null}
              </span>

              {/* Chunk 2: Primary Metric (Graduation Term + Delta) */}
              <span className="c-grad">
                <b className="num">{grad ?? '—'}</b>
                <span className={grad && dl.good ? 'ok' : 'late'} title={grad ? t('ws.delayHint') : undefined}>
                  {grad && dl.good ? <IconCheck size={12} /> : null}
                  {grad ? dl.text : ev ? `${ev.shortfall ? t('ws.short', { n: ev.shortfall }) : ev.validation.upperShortfall ? t('ws.upperShort', { n: ev.validation.upperShortfall }) : t('ws.creditUnknown')}` : ''}
                  {claimDiffers ? <IconWarn size={12} /> : null}
                </span>
              </span>

              {/* Chunk 3: Compact Load Fact */}
              {compactSummary ? <span className="tab-meta num">{compactSummary}</span> : null}

              {/* Chunk 4: Cost Flag or Differentiator */}
              <span className="tab-foot">
                {cost.hasFlags ? (
                  <span className="cost-tags">
                    {cost.tags.slice(0, 2).map((tag) => (
                      <span key={tag} className="cost-tag">
                        {tag}
                      </span>
                    ))}
                  </span>
                ) : null}
                {(issueCount > 0 || footerText) ? (
                  <span className="tab-note">
                    {issueCount > 0 ? <IconWarn size={13} /> : null}
                    <span>
                      {issueCount > 0 ? <span className="issues">{t('ws.issues', { n: issueCount })}</span> : null}
                      {footerText}
                    </span>
                  </span>
                ) : null}
              </span>
            </button>
          )
        })}
      </div>
      {strategies.length > 3 ? (
        <button type="button" className="link cmp-more" onClick={() => setShowAll(!showAll)}>
          {showAll ? (ko ? '계획 3개만 보기' : 'Show 3 plans') : ko ? `다른 계획 ${hidden}개 더 보기` : `Show ${hidden} more plan${hidden > 1 ? 's' : ''}`}
        </button>
      ) : null}
    </>
  )
}
