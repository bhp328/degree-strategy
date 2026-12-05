import type { Season } from '../engine/types'

/**
 * Sections scheduled at Mason Korea, read from masonkorea.gmu.edu/course_sections on 2026-12-05.
 * Only courses relevant to the CDS plan are listed. This is an observation, not a promise.
 */
export const OBSERVED_TERMS: Record<string, string[]> = {
  'Spring 2025': ['CDS 101', 'CDS 102', 'CDS 130', 'CDS 151', 'CDS 205', 'CDS 230', 'CDS 301', 'CDS 302', 'CDS 303', 'CDS 411', 'CSI 500', 'CSI 501', 'COMM 101', 'ENGH 100', 'ENGH 101', 'ENGH 302', 'HIST 125', 'MATH 113', 'MATH 114', 'MATH 203', 'STAT 250', 'STAT 350'],
  'Fall 2025': ['CDS 101', 'CDS 102', 'CDS 130', 'CDS 151', 'CDS 205', 'CDS 230', 'CDS 301', 'CDS 302', 'CDS 303', 'CDS 411', 'CSI 500', 'CSI 501', 'COMM 101', 'ENGH 100', 'ENGH 101', 'ENGH 302', 'HIST 125', 'MATH 113', 'MATH 114', 'MATH 203', 'STAT 250', 'STAT 350'],
  'Spring 2026': ['CDS 101', 'CDS 102', 'CDS 130', 'CDS 151', 'CDS 205', 'CDS 230', 'CDS 301', 'CDS 302', 'CDS 303', 'CDS 411', 'CSI 500', 'CSI 501', 'COMM 101', 'ENGH 100', 'ENGH 101', 'ENGH 302', 'HIST 125', 'MATH 113', 'MATH 114', 'MATH 203', 'STAT 250', 'STAT 350'],
  'Summer 2026': ['CDS 101', 'CDS 102', 'CDS 230', 'ENGH 101', 'ENGH 302'],
  'Fall 2026': ['CDS 101', 'CDS 102', 'CDS 130', 'CDS 151', 'CDS 205', 'CDS 230', 'CDS 251', 'CDS 301', 'CDS 302', 'CDS 303', 'CDS 468', 'CSI 500', 'COMM 101', 'ENGH 100', 'ENGH 101', 'ENGH 302', 'HIST 125', 'MATH 113', 'MATH 114', 'MATH 125', 'STAT 250', 'STAT 350'],
  'Spring 2027': ['CDS 101', 'CDS 102', 'CDS 130', 'CDS 151', 'CDS 230', 'CDS 292', 'CDS 301', 'CDS 302', 'CDS 303', 'CSI 500', 'COMM 101', 'ENGH 100', 'ENGH 101', 'ENGH 302', 'HIST 125', 'MATH 113', 'MATH 114', 'MATH 203', 'STAT 250', 'STAT 350'],
}

/** Extended-core electives seen at Mason Korea (any term). */
export const SONGDO_EXTCORE = ['CDS 205', 'CDS 251', 'CDS 292', 'CDS 411', 'CDS 468']

/** Seasons in which a course was observed at Mason Korea. */
export function observedSeasons(code: string): Season[] {
  const s = new Set<Season>()
  for (const [term, list] of Object.entries(OBSERVED_TERMS)) {
    if (list.includes(code)) s.add(term.split(' ')[0] as Season)
  }
  return [...s]
}

/** Which terms a course was observed in, for display. */
export function observedIn(code: string): string[] {
  return Object.entries(OBSERVED_TERMS)
    .filter(([, list]) => list.includes(code))
    .map(([t]) => t)
}
