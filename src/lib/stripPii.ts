import { scrubText } from './deidentify.ts'
import type { AcademicProfile } from './types.ts'

/**
 * Copy of the profile that is safe to write to localStorage: the identity bag (names, G-numbers, emails,
 * advisors) is emptied, and every other string is scrubbed of those values first (audit lines and
 * exception text can quote them). The in-memory profile keeps its `pii`, which the AI request builder uses
 * to scrub goals and free text; a reloaded stripped profile has an empty bag.
 */
export function stripPii(profile: AcademicProfile): AcademicProfile {
  const pii = profile.pii
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') return scrubText(v, pii)
    if (Array.isArray(v)) return v.map(walk)
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]))
    return v
  }
  const { pii: _dropped, ...rest } = profile
  return { ...(walk(rest) as Omit<AcademicProfile, 'pii'>), pii: { names: [], gNumbers: [], emails: [], advisors: [] } }
}
