import data from '../knowledge/masonCore.json' with { type: 'json' }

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
 * Courses the program's own plan names come first, then no "recommended prerequisite", then 100-level, then code.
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
  const rank = (c: CoreCourse): number => (o.prefer.has(c.code) ? 0 : 100) + (c.flags.includes('rec') ? 10 : 0) + Math.floor(level(c.code) / 100)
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
