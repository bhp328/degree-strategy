/** GMU undergraduate grade values (quality points per credit hour). */
export const GRADE_POINTS: Readonly<Record<string, number>> = {
  'A+': 4.0,
  A: 4.0,
  'A-': 3.67,
  'B+': 3.33,
  B: 3.0,
  'B-': 2.67,
  'C+': 2.33,
  C: 2.0,
  'C-': 1.67,
  D: 1.0,
  F: 0,
}

/** Grades that earn credit (undergraduate). D+/D- do not exist at GMU. */
const PASSING = new Set(['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D', 'S', 'P', 'T', 'TR', 'CR', 'XP'])

/** Grades that are not part of GPA and earn no credit. */
const NON_CREDIT = new Set(['W', 'IN', 'I', 'NC', 'NR', 'AU', 'IP', 'WD', 'X'])

/** Order used for "minimum grade" comparisons (higher is better). */
const ORDER = ['F', 'D', 'C-', 'C', 'C+', 'B-', 'B', 'B+', 'A-', 'A', 'A+']

export function normalizeGrade(g: string | null | undefined): string | null {
  if (g == null) return null
  const t = g.trim().toUpperCase().replace(/\s+/g, '')
  return t ? t : null
}

export function isLetterGrade(g: string | null | undefined): boolean {
  const n = normalizeGrade(g)
  return n !== null && Object.hasOwn(GRADE_POINTS, n)
}

export function gradePoints(g: string | null | undefined): number | undefined {
  const n = normalizeGrade(g)
  return n !== null && Object.hasOwn(GRADE_POINTS, n) ? GRADE_POINTS[n] : undefined
}

export function isPassingGrade(g: string | null | undefined): boolean {
  const n = normalizeGrade(g)
  return n !== null && PASSING.has(n)
}

export function isNonCreditGrade(g: string | null | undefined): boolean {
  const n = normalizeGrade(g)
  return n !== null && NON_CREDIT.has(n)
}

/** True when `grade` is at least `min` (letter grades only; pass-type grades satisfy any min). */
export function meetsMinGrade(grade: string | null | undefined, min: string | undefined): boolean {
  if (!min) return isPassingGrade(grade)
  const g = normalizeGrade(grade)
  if (g === null) return false
  if (g === 'T' || g === 'TR' || g === 'P' || g === 'S' || g === 'CR') return true
  const gi = ORDER.indexOf(g)
  const mi = ORDER.indexOf(normalizeGrade(min) ?? '')
  return gi >= 0 && mi >= 0 && gi >= mi
}

/** Regex source matching any grade token we recognise (used by parsers). */
export const GRADE_TOKEN = '(?:A\\+|A-|A|B\\+|B-|B|C\\+|C-|C|D|F|W|IN|NC|NR|AU|IP|S|P|T|TR|CR|XP|I)'
