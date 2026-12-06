import type { StrategyDiff } from './validate.ts'

/** A course-level view of a StrategyDiff: what moved between terms, what was added and what was removed. */
export interface CourseChange {
  code: string
  from?: string
  to?: string
  term?: string
}
export interface CourseDiff {
  moved: CourseChange[]
  added: CourseChange[]
  removed: CourseChange[]
}

const split = (key: string): { code: string; term: string } => {
  const i = key.lastIndexOf(' @ ')
  return i < 0 ? { code: key, term: '' } : { code: key.slice(0, i), term: key.slice(i + 3) }
}

/** "CODE @ Term" keys that left one term and appeared in another are a move; the rest are plain additions/removals. */
export function courseDiff(d: Pick<StrategyDiff, 'added' | 'removed'>): CourseDiff {
  const removed = d.removed.map(split)
  const added = d.added.map(split)
  const moved: CourseChange[] = []
  const stillRemoved: CourseChange[] = []
  const left = [...added]
  for (const r of removed) {
    const i = left.findIndex((a) => a.code === r.code)
    if (i >= 0) {
      moved.push({ code: r.code, from: r.term, to: left[i]!.term })
      left.splice(i, 1)
    } else stillRemoved.push({ code: r.code, term: r.term })
  }
  return { moved, added: left.map((a) => ({ code: a.code, term: a.term })), removed: stillRemoved }
}

export const courseDiffCount = (c: CourseDiff): number => c.moved.length + c.added.length + c.removed.length
