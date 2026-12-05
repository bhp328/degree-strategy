import type { Season, Term } from './types'

const ORDER: Season[] = ['Spring', 'Summer', 'Fall']

export function termIndex(t: Term): number {
  return t.year * 3 + ORDER.indexOf(t.season)
}

export function fromIndex(i: number): Term {
  return { year: Math.floor(i / 3), season: ORDER[((i % 3) + 3) % 3] }
}

export function nextTerm(t: Term): Term {
  return fromIndex(termIndex(t) + 1)
}

export function termKey(t: Term): string {
  return `${t.season} ${t.year}`
}

export function parseTermKey(key: string): Term | null {
  const m = key.trim().match(/^(Spring|Summer|Fall)\s+(\d{4})$/i)
  if (!m) return null
  const season = (m[1][0].toUpperCase() + m[1].slice(1).toLowerCase()) as Season
  return { season, year: Number(m[2]) }
}

export function compareTerms(a: Term, b: Term): number {
  return termIndex(a) - termIndex(b)
}

/** Number of Fall/Spring semesters between two terms (exclusive of `from`). */
export function regularTermsBetween(from: Term, to: Term): number {
  let n = 0
  for (let i = termIndex(from) + 1; i <= termIndex(to); i++) {
    if (fromIndex(i).season !== 'Summer') n++
  }
  return n
}

/**
 * Approximate Mason Korea calendar windows (2026–27 calendar: Fall from late August,
 * Spring from late Feb/early March to June, one summer term late June–July).
 * Used only to turn a service period into missed terms; shown as approximate in the UI.
 */
export const TERM_WINDOWS: Record<Season, { start: [number, number]; end: [number, number] }> = {
  Spring: { start: [3, 1], end: [6, 15] }, // [month, day]
  Summer: { start: [6, 25], end: [7, 31] },
  Fall: { start: [8, 24], end: [12, 18] },
}

export function termStart(t: Term): Date {
  const [m, d] = TERM_WINDOWS[t.season].start
  return new Date(Date.UTC(t.year, m - 1, d))
}

export function termEnd(t: Term): Date {
  const [m, d] = TERM_WINDOWS[t.season].end
  return new Date(Date.UTC(t.year, m - 1, d))
}

export function addMonths(d: Date, months: number): Date {
  const r = new Date(d.getTime())
  r.setUTCMonth(r.getUTCMonth() + months)
  return r
}

/** "2027-01" -> Date (1st of month, UTC). */
export function parseMonth(v: string): Date | null {
  const m = v.match(/^(\d{4})-(\d{2})$/)
  return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1)) : null
}

/** Term containing or following a date. */
export function termAtOrAfter(d: Date): Term {
  let t: Term = { season: 'Spring', year: d.getUTCFullYear() - 1 }
  while (termEnd(t) < d) t = nextTerm(t)
  return t
}

/**
 * Terms missed by a service period from `enlist` lasting `months`.
 * A term is missed if any part of it overlaps the service period.
 * The return term is the first Fall/Spring term starting after discharge.
 */
export function serviceAwayTerms(
  enlist: Date,
  months: number,
): { away: Term[]; returnTerm: Term; discharge: Date; leavesMidTerm: Term | null } {
  const discharge = addMonths(enlist, months)
  const away: Term[] = []
  let t = termAtOrAfter(enlist)
  const leavesMidTerm = termStart(t) < enlist ? t : null
  while (termStart(t) < discharge) {
    away.push(t)
    t = nextTerm(t)
  }
  while (t.season === 'Summer') t = nextTerm(t)
  return { away, returnTerm: t, discharge, leavesMidTerm }
}

export function formatMonth(d: Date): string {
  return d.toISOString().slice(0, 7)
}

export function formatTerm(t: Term | null): string {
  return t ? termKey(t) : '—'
}
