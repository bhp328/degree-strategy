import { computeStanding, GRADUATION_CREDITS } from '../lib/engine'
import type { AcademicProfile } from '../lib/types'
import type { TFn } from './i18n'

/**
 * Screen-reader text for the credit ring. The ring draws credits EARNED on the transcript
 * (completed + transfer/test, in-progress excluded) out of the 120 required, so the label is "earned / required".
 * When the degree audit prints its own applied-credit total for the whole degree, it is added separately,
 * because that number can include in-progress courses and differ from the transcript.
 */
export function creditRingLabel(profile: AcademicProfile, t: TFn): string {
  const st = computeStanding(profile.attempts)
  const root = profile.requirements.find((b) => b.kind === 'degree') ?? profile.requirements[0]
  const audit = root?.creditsApplied
  const base = t('prof.ringLabel', { earned: st.earnedCredits, total: GRADUATION_CREDITS, ip: st.inProgressCredits })
  return audit !== undefined && audit !== st.earnedCredits ? `${base} ${t('prof.ringAudit', { n: audit })}` : base
}
