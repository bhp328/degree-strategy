import { courseNumber } from '../lib/engine.ts'
import { compareTerms, parseTerm } from '../lib/terms.ts'

/**
 * What actually differs between two plans, computed from the plans themselves (never from the model's wording).
 * Works on any strategy-like object, so the validator (src/ai) and the compare cards (src/app) share it.
 */
export interface PlanLike {
  semesters: readonly { term: string; kind: string; courses: readonly { code: string; credits: number }[] }[]
}

export interface PlanShape {
  /** Summer terms that hold courses. */
  summers: number
  /** Regular (Spring/Fall) terms with courses, up to graduation. */
  regularTerms: number
  /** Most credits in one term. */
  peak: number
  /** Mean credits over regular terms with courses (one decimal). */
  avg: number
  /** Courses in the last term that holds any. */
  lastTermCourses: number
  /** Where 300+ credits sit: in the first half of the course-bearing terms, the second half, or evenly. null = none or too short. */
  upperTilt: 'front' | 'back' | 'even' | null
  leaveTerms: number
}

const credits = (m: PlanLike['semesters'][number]): number => m.courses.reduce((n, c) => n + c.credits, 0)
const isLeave = (m: PlanLike['semesters'][number]): boolean => m.kind === 'leave'

export function shapeOf(plan: PlanLike, graduationTerm: string | null): PlanShape {
  const upto = [...plan.semesters]
    .filter((m) => parseTerm(m.term) && (!graduationTerm || compareTerms(m.term, graduationTerm) <= 0))
    .sort((a, b) => compareTerms(a.term, b.term))
  const active = upto.filter((m) => !isLeave(m) && m.courses.length > 0)
  const regular = active.filter((m) => parseTerm(m.term)?.season !== 'Summer')
  const total = regular.reduce((n, m) => n + credits(m), 0)
  const upperOf = (m: PlanLike['semesters'][number]): number => m.courses.filter((c) => courseNumber(c.code) >= 300).reduce((n, c) => n + c.credits, 0)
  const upperAll = active.reduce((n, m) => n + upperOf(m), 0)
  let upperTilt: PlanShape['upperTilt'] = null
  if (upperAll > 0 && active.length >= 4) {
    const half = Math.floor(active.length / 2)
    const late = active.slice(active.length - half).reduce((n, m) => n + upperOf(m), 0) / upperAll
    upperTilt = late >= 0.62 ? 'back' : late <= 0.38 ? 'front' : 'even'
  }
  return {
    summers: active.length - regular.length,
    regularTerms: regular.length,
    peak: Math.max(0, ...active.map(credits)),
    avg: regular.length ? Math.round((total / regular.length) * 10) / 10 : 0,
    lastTermCourses: active.at(-1)?.courses.length ?? 0,
    upperTilt,
    leaveTerms: upto.filter(isLeave).length,
  }
}

/** Term structure signature: every term the plan occupies, its kind and credit load. */
function signature(plan: PlanLike): Map<string, { kind: string; credits: number }> {
  const out = new Map<string, { kind: string; credits: number }>()
  for (const m of plan.semesters) {
    const n = credits(m)
    if (isLeave(m) || n > 0) out.set(m.term, { kind: isLeave(m) ? 'leave' : m.kind === 'summer' ? 'summer' : 'study', credits: isLeave(m) ? 0 : n })
  }
  return out
}

/**
 * Two plans are effectively the same strategy when they occupy the same terms in the same way (leave, summer,
 * regular), reach graduation in the same term and differ by no more than two courses' worth of credits in total.
 */
export function nearDuplicate(a: PlanLike, b: PlanLike, gradA: string | null, gradB: string | null): boolean {
  if ((gradA ?? '') !== (gradB ?? '')) return false
  const sa = signature(a)
  const sb = signature(b)
  if (sa.size === 0 || sa.size !== sb.size) return false
  let diff = 0
  for (const [term, x] of sa) {
    const y = sb.get(term)
    if (!y || y.kind !== x.kind) return false
    diff += Math.abs(x.credits - y.credits)
  }
  return diff <= 6
}

/* ---------- shared vs own claims ---------- */

const norm = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
function bigrams(s: string): Map<string, number> {
  const m = new Map<string, number>()
  for (let i = 0; i < s.length - 1; i++) m.set(s.slice(i, i + 2), (m.get(s.slice(i, i + 2)) ?? 0) + 1)
  return m
}
/** Sørensen–Dice on character bigrams (works for Korean, which has no word spaces to rely on). */
export function similarity(a: string, b: string): number {
  const x = norm(a)
  const y = norm(b)
  if (!x || !y) return 0
  if (x === y) return 1
  const bx = bigrams(x)
  const by = bigrams(y)
  let hit = 0
  for (const [k, n] of bx) hit += Math.min(n, by.get(k) ?? 0)
  const total = Math.max(0, x.length - 1) + Math.max(0, y.length - 1)
  return total ? (2 * hit) / total : 0
}

/** First claim of `mine` that no claim of the `others` repeats (similar wording counts as shared). */
export function firstUniqueClaim<T extends { text: string }>(mine: readonly T[], others: readonly (readonly { text: string }[])[], threshold = 0.55): T | undefined {
  return mine.find((c) => !others.some((list) => list.some((o) => similarity(c.text, o.text) >= threshold)))
}
