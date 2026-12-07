import data from '../knowledge/masonCore.json' with { type: 'json' }
import offerings from '../knowledge/masonKoreaOfferings.json' with { type: 'json' }

/**
 * Official Mason Core course lists (catalog 2025-2026, scripts/fetch-mason-core.mjs). Code picks a real course for an
 * open Mason Core slot only from these lists; it never makes up a course. Songdo (Mason Korea) offerings are not in
 * any source we have, so every pick is "recommended, you can change it".
 */
export interface CoreCourse {
  code: string
  title: string
  /** null for variable-credit courses ("0-1"). */
  credits: number | null
  cats: string[]
  flags: string[]
}

export const MASON_CORE_SOURCE: string = data.source

export const MASON_CORE: readonly CoreCourse[] = (data.courses as string[][]).map(([code = '', title = '', cr = '', cats = '', flags = '']) => ({
  code,
  title,
  credits: /^\d+$/.test(cr) ? Number(cr) : null,
  cats: cats.split(' ').filter(Boolean),
  flags: flags.split('+').filter(Boolean),
}))

const BY_CODE = new Map(MASON_CORE.map((c) => [c.code, c]))
export const coreCourse = (code: string): CoreCourse | undefined => BY_CODE.get(code)

/** Official Mason Korea section lists (scripts/fetch-mk-sections.mjs): which courses Songdo actually ran in a term. */
const MK_TERMS: Record<string, ReadonlySet<string>> = Object.fromEntries(Object.entries(offerings.terms as Record<string, { codes: string[] }>).map(([t, v]) => [t, new Set(v.codes)]))
export const MK_OFFERINGS_SOURCE: string = offerings.source
/** Terms with a published Songdo section list. */
export const mkListedTerms = (): string[] => Object.keys(MK_TERMS)
/** true / false when the term's Songdo list is published, undefined when it is not. */
export const offeredAtSongdo = (code: string, term: string): boolean | undefined => MK_TERMS[term]?.has(code)
/** Songdo ran the course in some listed term: a hint that it is offered there, not a promise. */
export const recentlyAtSongdo = (code: string): boolean => Object.values(MK_TERMS).some((x) => x.has(code))

/** Attribute codes the catalog lists, e.g. UFA, UGCX. Audit-only codes (UITG, UITE, UITT) count as UITC. */
const ALIAS: Record<string, string> = { UITG: 'UITC', UITE: 'UITC', UITT: 'UITC' }
export const CORE_CATS = new Set(MASON_CORE.flatMap((c) => c.cats))
export const coreCat = (attr: string): string | undefined => {
  const a = ALIAS[attr] ?? attr
  return CORE_CATS.has(a) ? a : undefined
}

/** Categories that must stay inside the student's own major (Mason Apex, Writing Intensive in the major). */
export const MAJOR_ONLY = new Set(['UAPX', 'UWIM'])

export interface CorePick {
  code: string
  title: string
  /** Other courses from the same official list, different subjects. */
  alts: string[]
}

const level = (code: string): number => Number(/(\d{3})/.exec(code)?.[1] ?? 0)
const subject = (code: string): string => code.split(' ')[0] ?? code

/**
 * Best course whose catalog categories cover every group (one category from each group), plus 2-3 alternatives.
 *  - exactly `credits` credits, not already taken or planned
 *  - lower-level slot: 100-299, no required prerequisite, no class-standing or major limit
 *  - upper-level slot: 300+, no required prerequisite or major limit
 *  - Mason Apex / Writing Intensive: only courses the student's program names (e.g. CDS 492)
 * Courses the program's own plan names come first, then courses Songdo has run (official section list), then no
 * "recommended prerequisite", then 100-level, then code.
 */
export function pickCore(groups: readonly (readonly string[])[], o: { upper: boolean; credits: number; exclude: ReadonlySet<string>; prefer: ReadonlySet<string> }): CorePick | null {
  const majorOnly = groups.some((g) => g.some((x) => MAJOR_ONLY.has(x)))
  const ok = (c: CoreCourse): boolean => {
    if (c.credits !== o.credits || o.exclude.has(c.code)) return false
    if (!groups.every((g) => g.some((x) => c.cats.includes(x)))) return false
    if (majorOnly) return o.prefer.has(c.code)
    if (c.flags.includes('pre') || c.flags.includes('major')) return false
    const lv = level(c.code)
    return o.upper ? lv >= 300 : lv < 300 && !c.flags.includes('class')
  }
  // the program's own plan first, then courses Songdo has actually run, then no recommended prerequisite, then level
  const rank = (c: CoreCourse): number => (o.prefer.has(c.code) ? 0 : 100) + (recentlyAtSongdo(c.code) ? 0 : 20) + (c.flags.includes('rec') ? 10 : 0) + Math.floor(level(c.code) / 100)
  const list = MASON_CORE.filter(ok).sort((a, b) => rank(a) - rank(b) || a.code.localeCompare(b.code))
  const best = list[0]
  if (!best) return null
  // alternatives: other subjects first; when the strict list is short, any level or class standing (still no
  // required prerequisite or major limit), so a one-course list (Global History: HIST 125) still shows HIST 394
  const relaxed = majorOnly
    ? []
    : MASON_CORE.filter((c) => c.credits === o.credits && !o.exclude.has(c.code) && groups.every((g) => g.some((x) => c.cats.includes(x))) && !c.flags.includes('pre') && !c.flags.includes('major')).sort(
        (a, b) => rank(a) - rank(b) || a.code.localeCompare(b.code),
      )
  const pool = [...list, ...relaxed].filter((c, i, all) => c.code !== best.code && all.findIndex((x) => x.code === c.code) === i)
  const subjects = new Set([subject(best.code)])
  const alts: string[] = []
  for (const c of pool) {
    if (alts.length >= 3) break
    if (subjects.has(subject(c.code))) continue
    subjects.add(subject(c.code))
    alts.push(c.code)
  }
  for (const c of pool) if (alts.length < 2 && !alts.includes(c.code)) alts.push(c.code)
  return { code: best.code, title: best.title, alts }
}

export interface WaitAlt {
  code: string
  title: string
  /** Mason Core categories it shares with the waitlisted course. */
  cats: string[]
  /** true: on the official Songdo list for `term`; false: not on it; undefined: list not published. */
  atSongdo: boolean | undefined
}

/**
 * Ordered backups for a waitlisted course: same Mason Core requirement first, then on the official Songdo section list
 * for the term, then Songdo ran it recently, then no "recommended prerequisite". Never a course with a required
 * prerequisite, class-standing or major limit, or one already taken / planned.
 */
export function waitlistAlternatives(code: string, term: string, exclude: ReadonlySet<string>, max = 4): WaitAlt[] {
  const w = BY_CODE.get(code)
  if (!w || !w.cats.length) return []
  const rank = (c: CoreCourse): number => {
    const at = offeredAtSongdo(c.code, term)
    // same upper/lower level keeps the 300+ credit count unchanged
    const sameLevel = (level(c.code) >= 300) === (level(w.code) >= 300)
    return (at === true ? 0 : 40) + (recentlyAtSongdo(c.code) ? 0 : 20) + (c.flags.includes('rec') ? 10 : 0) + (sameLevel ? 0 : 5)
  }
  return MASON_CORE.filter(
    (c) =>
      c.code !== code &&
      !exclude.has(c.code) &&
      c.credits === w.credits &&
      c.cats.some((x) => w.cats.includes(x)) &&
      !c.flags.some((f) => f === 'pre' || f === 'major' || f === 'class') &&
      // when the term's Songdo list is published, a backup must be on it
      offeredAtSongdo(c.code, term) !== false,
  )
    .sort((a, b) => rank(a) - rank(b) || a.code.localeCompare(b.code))
    .slice(0, max)
    .map((c) => ({ code: c.code, title: c.title, cats: c.cats.filter((x) => w.cats.includes(x)), atSongdo: offeredAtSongdo(c.code, term) }))
}
