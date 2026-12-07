import { parseTerm, termIndex, compareTerms } from '../lib/terms'

/** One term of a code-built plan preview, as the goal step draws it. */
export interface StripTerm {
  term: string
  kind: string
  campus: string
}
export interface PreviewPlan {
  id: string
  name: string
  graduationTerm: string
  maxLoad: number
  strip: StripTerm[]
}

export type CellKind = 'study' | 'fx' | 'summer' | 'leave' | 'none'

/** Every term any plan uses, oldest first: the shared columns of the comparison strip. */
export function stripColumns(plans: readonly PreviewPlan[]): string[] {
  const seen = new Map<number, string>()
  for (const p of plans)
    for (const m of p.strip) {
      const t = parseTerm(m.term)
      if (t) seen.set(termIndex(t), m.term)
    }
  return [...seen].sort((a, b) => a[0] - b[0]).map(([, term]) => term)
}

export function cellKind(m: StripTerm | undefined): CellKind {
  if (!m) return 'none'
  if (m.kind === 'leave' || m.kind === 'intern') return 'leave'
  if (m.kind === 'summer') return 'summer'
  return m.campus === 'Fairfax' ? 'fx' : 'study'
}

/** "Spring 2027" -> "Sp27" for narrow column heads. */
export function shortTerm(term: string): string {
  const t = parseTerm(term)
  if (!t) return term
  return `${t.season === 'Spring' ? 'Sp' : t.season === 'Summer' ? 'Su' : 'Fa'}${String(t.year).slice(2)}`
}

/** Fall/spring terms from a to b (a summer counts as half), rounded up: "how many semesters later". */
export function regularTermsLater(a: string, b: string): number {
  const ord = (raw: string): number | null => {
    const t = parseTerm(raw)
    if (!t) return null
    return t.year * 2 + (t.season === 'Fall' ? 1 : t.season === 'Summer' ? 0.5 : 0)
  }
  const x = ord(a)
  const y = ord(b)
  if (x === null || y === null || y <= x) return 0
  return Math.ceil(y - x)
}

/** The earliest-graduating plan (first on ties). */
export function fastest<T extends { graduationTerm: string }>(plans: readonly T[]): T | undefined {
  return plans.reduce<T | undefined>((best, p) => (!best || compareTerms(p.graduationTerm, best.graduationTerm) < 0 ? p : best), undefined)
}

/**
 * The cost of the slowest plan, said as a loss ("…이면 Spring 2030, 3학기 늦어져요").
 * Empty when every plan ends in the same term.
 */
export function lossLine(plans: readonly PreviewPlan[], lang: 'ko' | 'en'): string {
  const fast = fastest(plans)
  if (!fast) return ''
  const slow = plans.reduce<PreviewPlan | undefined>((w, p) => (!w || compareTerms(p.graduationTerm, w.graduationTerm) > 0 ? p : w), undefined)
  if (!slow) return ''
  const n = regularTermsLater(fast.graduationTerm, slow.graduationTerm)
  if (n === 0) return ''
  return lang === 'ko'
    ? `학기당 최대 ${slow.maxLoad}학점으로 가면 ${slow.graduationTerm}, ${n}학기 늦어져요.`
    : `At up to ${slow.maxLoad} credits a term you finish in ${slow.graduationTerm}, ${n} semester${n > 1 ? 's' : ''} later.`
}
