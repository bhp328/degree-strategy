import type { Prereq, SlotCategory } from './types'

export interface PrereqContext {
  /** Courses finished before the term being planned. */
  done: Set<string>
  /** Courses placed in the term being planned (for corequisites). */
  sameTerm: Set<string>
  /** Credits earned before the term being planned. */
  creditsBefore: number
  /** Slot categories completed before the term. */
  doneCategories?: Set<SlotCategory>
}

export function prereqMet(p: Prereq | undefined, ctx: PrereqContext): boolean {
  if (!p) return true
  if (typeof p === 'string') return ctx.done.has(p)
  if ('all' in p) return p.all.every((q) => prereqMet(q, ctx))
  if ('any' in p) return p.any.some((q) => prereqMet(q, ctx))
  if ('minCredits' in p) return ctx.creditsBefore >= p.minCredits
  if ('coreq' in p) return ctx.done.has(p.coreq) || ctx.sameTerm.has(p.coreq)
  if ('category' in p) return ctx.doneCategories?.has(p.category) ?? false
  return true
}

/** All course codes mentioned in an expression. */
export function prereqCourses(p: Prereq | undefined): string[] {
  if (!p) return []
  if (typeof p === 'string') return [p]
  if ('all' in p) return p.all.flatMap(prereqCourses)
  if ('any' in p) return p.any.flatMap(prereqCourses)
  if ('coreq' in p) return [p.coreq]
  return []
}

/** Human-readable form, e.g. "MATH 113 and (STAT 250 or STAT 344)". */
export function describePrereq(p: Prereq | undefined): string {
  if (!p) return 'None'
  if (typeof p === 'string') return p
  if ('all' in p) return p.all.map((q) => wrap(q, describePrereq(q))).join(' and ')
  if ('any' in p) return p.any.map((q) => wrap(q, describePrereq(q))).join(' or ')
  if ('minCredits' in p) return `${p.minCredits}+ earned credits`
  if ('coreq' in p) return `${p.coreq} (may be taken together)`
  if ('category' in p) return `a ${p.category} course`
  return ''
}

function wrap(q: Prereq, s: string): string {
  return typeof q === 'object' && ('all' in q || 'any' in q) ? `(${s})` : s
}
