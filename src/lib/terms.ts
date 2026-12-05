export type Season = 'Spring' | 'Summer' | 'Fall'
export interface Term {
  season: Season
  year: number
}

const SEASONS: readonly Season[] = ['Spring', 'Summer', 'Fall']

/**
 * Parses "Spring 2026", "FALL '26", "Fall 26", "2026 Fall". Winter is not modelled
 * (GMU has no regular Winter term; Winter session maps to null).
 */
export function parseTerm(raw: string | null | undefined): Term | null {
  if (!raw) return null
  const m =
    /\b(spring|summer|fall|autumn)\b\W*(?:'|’)?(\d{4}|\d{2})\b/i.exec(raw) ??
    /\b(\d{4})\W+(spring|summer|fall|autumn)\b/i.exec(raw)
  if (!m) return null
  let seasonWord: string
  let yearWord: string
  if (/^\d/.test(m[1] ?? '')) {
    yearWord = m[1] ?? ''
    seasonWord = m[2] ?? ''
  } else {
    seasonWord = m[1] ?? ''
    yearWord = m[2] ?? ''
  }
  const w = seasonWord.toLowerCase()
  const season: Season = w === 'spring' ? 'Spring' : w === 'summer' ? 'Summer' : 'Fall'
  let year = Number(yearWord)
  if (yearWord.length === 2) year += 2000
  if (!Number.isFinite(year) || year < 1990 || year > 2100) return null
  return { season, year }
}

export function formatTerm(t: Term): string {
  return `${t.season} ${t.year}`
}

/** Normalises any recognised term string to "Season YYYY"; returns '' when unrecognised. */
export function normalizeTerm(raw: string | null | undefined): string {
  const t = parseTerm(raw)
  return t ? formatTerm(t) : ''
}

/** Monotonic index: Spring < Summer < Fall within a year. */
export function termIndex(t: Term): number {
  return t.year * 3 + SEASONS.indexOf(t.season)
}

export function compareTerms(a: string | Term, b: string | Term): number {
  const ta = typeof a === 'string' ? parseTerm(a) : a
  const tb = typeof b === 'string' ? parseTerm(b) : b
  if (!ta || !tb) return 0
  return termIndex(ta) - termIndex(tb)
}

export function nextTerm(t: Term, opts: { includeSummer?: boolean } = {}): Term {
  const includeSummer = opts.includeSummer ?? true
  switch (t.season) {
    case 'Spring':
      return includeSummer ? { season: 'Summer', year: t.year } : { season: 'Fall', year: t.year }
    case 'Summer':
      return { season: 'Fall', year: t.year }
    case 'Fall':
      return { season: 'Spring', year: t.year + 1 }
  }
}

/** The next `n` terms AFTER `from`. */
export function nextTerms(from: string | Term, n: number, opts: { includeSummer?: boolean } = {}): Term[] {
  let cur = typeof from === 'string' ? parseTerm(from) : from
  if (!cur || n <= 0) return []
  const out: Term[] = []
  for (let i = 0; i < n; i++) {
    cur = nextTerm(cur, opts)
    out.push(cur)
  }
  return out
}

/** First regular planning term, bounded by both the calendar and the last known enrollment. */
export function nextPlanningTerm(asOf: Date, lastEnrollment?: string | null): string {
  const year = asOf.getUTCFullYear()
  const calendar = asOf.getUTCMonth() <= 4 ? `Fall ${year}` : `Spring ${year + 1}`
  const previous = parseTerm(lastEnrollment)
  if (!previous) return calendar
  const next = formatTerm(nextTerm(previous, { includeSummer: false }))
  return compareTerms(next, calendar) > 0 ? next : calendar
}
