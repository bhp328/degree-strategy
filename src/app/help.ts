import { computeGpa, computeStanding } from '../lib/engine'
import type { AcademicProfile } from '../lib/types'
import type { QuickAnswers } from './quick'

/**
 * Signals that a person, not a plan, should come next (docs/REVIEW-2026-12-07.md, item 2): low or falling GPA,
 * several failed/withdrawn courses in one term, or a leave/military decision. Code only, from the student's record.
 */
export type HelpSignal = 'low-gpa' | 'gpa-drop' | 'fails' | 'leave'

export const LINKS = {
  advising: 'https://masonkorea.gmu.edu/advising-and-course-registration/academic-advising/overview',
  counseling: 'https://masonkorea.gmu.edu/resources-and-services/counseling-and-wellness',
  arc: 'https://masonkorea.gmu.edu/resources-and-services/academic-resource-center',
  stellic: 'https://stellic.gmu.edu/',
  patriotWeb: 'https://patriotweb.gmu.edu/',
  waitlists: 'https://registrar.gmu.edu/topics/waitlists/',
} as const

export function helpSignals(profile: AcademicProfile | null, quick?: Pick<QuickAnswers, 'next'>): HelpSignal[] {
  const out: HelpSignal[] = []
  if (profile && profile.attempts.length > 0) {
    const standing = computeStanding(profile.attempts)
    const done = profile.attempts.filter((a) => a.status === 'completed' && a.term)
    const last = standing.lastCompletedTerm
    const lastTerm = last ? done.filter((a) => a.term === last) : []
    const termGpa = lastTerm.length > 0 ? computeGpa(lastTerm).gpa : null
    if (standing.gpa !== null && standing.gpa < 2.0) out.push('low-gpa')
    else if (termGpa !== null && (termGpa < 2.0 || (standing.gpa !== null && standing.gpa - termGpa >= 0.7))) out.push('gpa-drop')
    if (lastTerm.filter((a) => a.grade === 'F' || a.grade === 'W').length >= 2) out.push('fails')
  }
  if (quick && (quick.next === 'leave' || quick.next === 'military')) out.push('leave')
  return out
}
