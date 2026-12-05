import { courseNumber } from './engine.ts'
import type { RequirementBlock, StillNeededOption } from './types.ts'

const CODE_RE = /^([A-Z]{2,5}) (\d{3}[A-Z]?)$/

export function subjectOf(code: string): string {
  return CODE_RE.exec(code)?.[1] ?? ''
}

/**
 * Tests a course code against one audit pattern such as "CDS 3XX/4XX", "MLSC 100 to MLSC 399",
 * "** 3~ to ** 6~" or an explicit code. Returns null when the pattern is not understood.
 */
export function matchesPattern(code: string, pattern: string): boolean | null {
  const p = pattern.trim().toUpperCase().replace(/\s+/g, ' ')
  const subj = subjectOf(code)
  const num = courseNumber(code)
  if (!subj) return null
  if (CODE_RE.test(p)) return p === code
  const range = /^([A-Z]{2,5}) (\d{3}) TO ([A-Z]{2,5}) (\d{3})$/.exec(p)
  if (range) {
    if (range[1] !== range[3]) return null
    if (range[1] !== subj) return false
    return num >= Number(range[2]) && num <= Number(range[4])
  }
  const starRange = /^(\*+) (\d)(?:XX|~|--) TO (\*+) (\d)(?:XX|~|--)$/.exec(p)
  if (starRange) {
    const lvl = Math.floor(num / 100)
    return lvl >= Number(starRange[2]) && lvl <= Number(starRange[4])
  }
  const levels = /^(\S+) (\d(?:XX|~|--))(?:\/(\d(?:XX|~|--)))*$/.exec(p)
  if (levels) {
    const digits = [...p.matchAll(/(\d)(?:XX|~|--)/g)].map((m) => Number(m[1]))
    const s = levels[1] ?? ''
    if (!s.startsWith('*') && s !== subj) return false
    return digits.includes(Math.floor(num / 100))
  }
  return null
}

/** true = matches, false = does not, null = cannot tell (attribute-only rules, unknown patterns). */
export function matchesOption(code: string, opt: StillNeededOption): boolean | null {
  if (opt.codes.includes(code)) return true
  let unknown = opt.attributes.length > 0
  for (const p of opt.patterns) {
    const m = matchesPattern(code, p)
    if (m === true) return true
    if (m === null) unknown = true
  }
  return unknown ? null : false
}

/** Walks every block (depth-first). */
export function walkBlocks(blocks: readonly RequirementBlock[], fn: (b: RequirementBlock, path: string[]) => void, path: string[] = []): void {
  for (const b of blocks) {
    fn(b, path)
    walkBlocks(b.children, fn, [...path, b.title])
  }
}
