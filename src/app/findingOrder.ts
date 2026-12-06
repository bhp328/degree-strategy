import type { Finding, Severity } from './model'

const SEV: Record<Severity, number> = { high: 0, medium: 1, low: 2 }

/** Local findings that restate a rule for every student instead of reporting something in this student's records. */
const GENERIC_LOCAL = /^fairfax-gate$/

/** Order among personal findings of the same severity: what the student can act on first. */
const RANK: [RegExp, number][] = [
  [/^already-satisfied:/, 0],
  [/^nearly-done:/, 1],
  [/^bottleneck:/, 2],
  [/^gpa-/, 3],
  [/^pgpa:/, 3],
  [/^upper-squeeze$/, 4],
  [/^plan:duplicate/, 5],
  [/^(no-requirement|unclear):/, 6],
  [/^retake:/, 7],
  [/^overload-now$/, 8],
  [/^pace$/, 9],
]
const rankOf = (id: string): number => RANK.find(([re]) => re.test(id))?.[1] ?? 10

const COURSE_OR_TERM = /\b[A-Z]{2,5} ?\d{3}\b|\b(?:Spring|Summer|Fall) \d{4}\b|\d+\s*학점|\d+\s*credits?\b/

/** An AI finding is a general notice when it only cites a policy and names nothing from the student's records. */
export function isGeneric(f: Pick<Finding, 'id' | 'basis' | 'title' | 'detail' | 'local'>): boolean {
  if (f.local) return GENERIC_LOCAL.test(f.id.replace(/^local:/, ''))
  return f.basis === 'official' && !COURSE_OR_TERM.test(`${f.title} ${f.detail}`)
}

/** Personal findings first (by severity, then by what is most actionable), general notices after, each marked. */
export function orderFindings(items: readonly Finding[]): Finding[] {
  return items
    .map((f, i) => ({ f: { ...f, generic: isGeneric(f) }, i }))
    .sort((a, b) => Number(a.f.generic) - Number(b.f.generic) || SEV[a.f.severity] - SEV[b.f.severity] || rankOf(a.f.id.replace(/^local:/, '')) - rankOf(b.f.id.replace(/^local:/, '')) || a.i - b.i)
    .map((x) => x.f)
}
