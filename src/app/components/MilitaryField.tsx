import { MILITARY_WORDS, militaryTermsFrom } from '../../ai/constraints'
import { useStore } from '../store'

/**
 * Appears only when the goal mentions military service. The student sets the service length in semesters
 * (stepper, default 3) or says "not sure": then code assumes 3 terms and labels it as an assumption.
 * A length written in the goal text always wins over this control.
 * Mount: `<MilitaryField goal={text} />` on the goal screen, below the goal textarea.
 */
export function MilitaryField({ goal }: { goal: string }) {
  const s = useStore()
  const { t } = s
  if (!MILITARY_WORDS.test(goal)) return null
  const stated = militaryTermsFrom(goal)
  const unknown = s.militaryTerms === null
  const value = s.militaryTerms ?? 3
  return (
    <fieldset className="mil" disabled={stated !== null || !!s.busy}>
      <legend>{t('mil.label')}</legend>
      <span className="stepper">
        <button type="button" className="tbtn" aria-label={t('mil.dec')} disabled={unknown || value <= 1} onClick={() => s.setMilitaryTerms(value - 1)}>−</button>
        <output className="num" aria-live="polite">{t('mil.terms', { n: stated ?? value })}</output>
        <button type="button" className="tbtn" aria-label={t('mil.inc')} disabled={unknown || value >= 6} onClick={() => s.setMilitaryTerms(value + 1)}>+</button>
      </span>
      <label className="unk">
        <input type="checkbox" checked={stated === null && unknown} onChange={(e) => s.setMilitaryTerms(e.target.checked ? null : value)} />
        {t('mil.unknown')}
      </label>
      {unknown && stated === null ? <small className="muted">{t('mil.unknownNote')}</small> : null}
    </fieldset>
  )
}
