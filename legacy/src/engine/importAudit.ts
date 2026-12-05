import type { CourseRecord, Season } from './types'

/**
 * Parse course lines from text copied (or extracted) from GMU's Stellic degree audit.
 * Observed line shapes (Nov 2026 export):
 *   "CDS 101 Intro Computatnl/Data Sciences 3 CREDITS TAKEN IN SPRING '26 A"
 *   "CDS 102 Intro Comp/Data Sciences Lab 1 CREDITS TAKEN IN SPRING '26\nA-"
 *   "ACCT 203 Survey of Accounting 3 CREDITS\nCURRENTLY TAKING IN FALL '26"
 * The same course appears under several requirement blocks; results are de-duplicated.
 * Everything runs in the browser; nothing is uploaded.
 */
const LINE = new RegExp(
  String.raw`(?:^|\n)[ \t]*([A-Z]{2,4}) (\d{3}[A-Z]?) ((?:(?![A-Z]{2,4} \d{3}\b)[^\n])+?) (\d+(?:\.\d+)?) CREDITS\s+(TAKEN IN|CURRENTLY TAKING IN) (SPRING|SUMMER|FALL|WINTER) '(\d{2})(?:[ \t]+|\n)?([A-F][+-]?|P|S|W|IP|XP|NC)?(?=\s|$)`,
  'g',
)

export interface ImportResult {
  records: CourseRecord[]
  skippedDuplicates: number
  notes: string[]
}

export function parseAuditText(text: string): ImportResult {
  const norm = text.replace(/\r\n?/g, '\n').replace(/[‘’]/g, "'")
  const byCode = new Map<string, CourseRecord>()
  let dup = 0
  const notes: string[] = []
  for (const m of norm.matchAll(LINE)) {
    const code = `${m[1]} ${m[2]}`
    const season = m[6] as string
    const year = 2000 + Number(m[7])
    const rec: CourseRecord = {
      code,
      title: m[3].trim(),
      credits: Number(m[4]),
      status: m[5] === 'TAKEN IN' ? 'completed' : 'in-progress',
      term:
        season === 'WINTER'
          ? undefined
          : { season: (season[0] + season.slice(1).toLowerCase()) as Season, year },
      grade: m[5] === 'TAKEN IN' ? m[8] : undefined,
    }
    if (season === 'WINTER') notes.push(`${code}: winter term kept without a term label.`)
    if (rec.grade === 'W') {
      notes.push(`${code}: withdrawn (W) — not counted as completed.`)
      continue
    }
    if (byCode.has(code)) {
      dup++
      continue
    }
    byCode.set(code, rec)
  }
  if (byCode.size === 0 && norm.trim().length > 0) {
    notes.push(
      'No course lines recognised. Copy the audit page from Stellic (or upload its PDF) — lines look like "CDS 101 … 3 CREDITS TAKEN IN SPRING \'26 A".',
    )
  }
  return { records: [...byCode.values()], skippedDuplicates: dup, notes }
}

/** Extract program hints such as catalog year from the audit header. */
export function parseAuditHints(text: string): { program?: string; catalog?: string; campus?: string } {
  const program = text.match(/\b(BS|BA) ([A-Za-z&' ]+?) \[([A-Z]{2}-[A-Z]{2}-[A-Z]+)\]/)
  const catalog = text.match(/Applied Version: Catalog (\d{4})/)
  const campus = text.match(/Campus\s*\n\s*([^\n]+)/)
  return {
    program: program ? `${program[1]} ${program[2].trim()}` : undefined,
    catalog: catalog ? catalog[1] : undefined,
    campus: campus ? campus[1].trim() : undefined,
  }
}
