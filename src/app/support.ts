import { resolveProgram } from '../ai/knowledge'
import type { AcademicProfile } from '../lib/types'

/** Majors checked end to end with a real audit. Everything else is shown as "in preparation (beta)". */
export const VERIFIED_PROGRAMS: ReadonlySet<string> = new Set(['cds-bs'])

export type Support = 'verified' | 'beta' | 'unknown'

export function supportOf(profile: AcademicProfile | null): Support {
  const id = profile ? resolveProgram(profile.student)?.id : undefined
  if (!id) return 'unknown'
  return VERIFIED_PROGRAMS.has(id) ? 'verified' : 'beta'
}
