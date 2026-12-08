import type { PrereqExpr, PrereqMap } from '../lib/engine.ts'
import core from '../knowledge/masonCore.json' with { type: 'json' }

/** "an approved literature course" (ENGH 302): any course on the official Mason Core Literature list. */
const LITERATURE: string[] = (core.courses as string[][])
  .filter((c) => c[3] === 'ULIT')
  .map((c) => c[0]!)
  .sort((a, b) => Number(!a.startsWith('ENGH ')) - Number(!b.startsWith('ENGH ')) || a.localeCompare(b)) // English courses first (shown as examples)

/** One entry of `prereqChains` in src/knowledge/programs.json. */
export interface RawChain {
  course: string
  prereqs: { code: string; minGrade?: string; concurrent?: boolean }[]
}

const GRADED = new Set(['D', 'C-', 'C', 'C+', 'B-', 'B', 'B+', 'A-', 'A'])
const CODE_TOKEN = /^([A-Z]{2,5})\s+(\d{3}[A-Z]?)/

type Tok = { t: 'code'; v: string } | { t: 'and' | 'or' | '(' | ')' }

/** Tokenises text like "MATH 114 (or 114T/116)" or "ECON 103 and (MATH 108 or MATH 113)". null = contains prose. */
function tokenize(raw: string): Tok[] | null {
  let s = raw
    .replace(/\s*\(\s*or\s+([^)]*)\)/gi, ' or ($1)')
    .replace(/\//g, ' / ')
    .replace(/([()])/g, ' $1 ')
    .replace(/\s+/g, ' ')
    .trim()
  const out: Tok[] = []
  let subject = ''
  while (s.length > 0) {
    const m = CODE_TOKEN.exec(s)
    if (m) {
      subject = m[1] ?? ''
      out.push({ t: 'code', v: `${m[1]} ${m[2]}` })
      s = s.slice(m[0].length).trim()
      continue
    }
    const bare = /^(\d{3}[A-Z]?)(?![\w])/.exec(s)
    if (bare && subject) {
      out.push({ t: 'code', v: `${subject} ${bare[1]}` })
      s = s.slice(bare[0].length).trim()
      continue
    }
    const w = /^(and|or|\/|\(|\))/i.exec(s)
    if (!w) return null
    const word = (w[1] ?? '').toLowerCase()
    out.push({ t: word === 'and' ? 'and' : word === '(' ? '(' : word === ')' ? ')' : 'or' })
    s = s.slice(w[0].length).trim()
  }
  return out
}

/** Codes that appear in a free-text prerequisite or course field, in order. */
export function codesIn(raw: string): string[] {
  return (tokenize(raw) ?? []).flatMap((t) => (t.t === 'code' ? [t.v] : []))
}

function parseExpr(toks: Tok[], grade: string | undefined, coreq: boolean): PrereqExpr | null {
  let i = 0
  const leaf = (code: string): PrereqExpr => ({ code, ...(grade ? { minGrade: grade } : {}), ...(coreq ? { coreq: true } : {}) })
  const atom = (): PrereqExpr | null => {
    const t = toks[i]
    if (!t) return null
    if (t.t === 'code') {
      i++
      return leaf(t.v)
    }
    if (t.t === '(') {
      i++
      const e = orExpr()
      if (toks[i]?.t !== ')') return null
      i++
      return e
    }
    return null
  }
  const andExpr = (): PrereqExpr | null => {
    const first = atom()
    if (!first) return null
    const items = [first]
    while (toks[i]?.t === 'and') {
      i++
      const n = atom()
      if (!n) return null
      items.push(n)
    }
    return items.length === 1 ? first : { all: items }
  }
  const orExpr = (): PrereqExpr | null => {
    const first = andExpr()
    if (!first) return null
    const items = [first]
    while (toks[i]?.t === 'or') {
      i++
      const n = andExpr()
      if (!n) return null
      items.push(n)
    }
    return items.length === 1 ? first : { any: items }
  }
  const e = orExpr()
  return e && i === toks.length ? e : null
}

/**
 * Converts the knowledge-base chains into the engine's PrereqMap. Recommended-only items ("rec"),
 * non-course conditions ("30 earned credits") and prose are skipped, never guessed.
 */
export function buildPrereqMap(chains: readonly RawChain[], opts: { recommended?: boolean } = {}): { map: PrereqMap; skipped: string[] } {
  const map: Record<string, PrereqExpr> = {}
  const skipped: string[] = []
  for (const ch of chains) {
    const courses = codesIn(ch.course)
    if (courses.length === 0) continue
    const items: PrereqExpr[] = []
    for (const p of ch.prereqs) {
      // `recommended`: only the "rec" items, as plain ordering hints (the planner keeps them before the course)
      const grade = opts.recommended ? (p.minGrade === 'rec' ? 'D' : undefined) : p.minGrade
      if (!grade || !GRADED.has(grade)) continue
      const toks = tokenize(p.code)
      const e = /approved literature course/i.test(p.code) && LITERATURE.length
        ? { any: LITERATURE.map((code) => ({ code, minGrade: grade })) }
        : toks ? parseExpr(toks, grade, p.concurrent === true) : null
      if (e) items.push(e)
      else skipped.push(`${ch.course} <- ${p.code}`)
    }
    if (items.length === 0) continue
    const first = items[0]
    const expr: PrereqExpr = items.length === 1 && first ? first : { all: items }
    for (const c of courses) map[c] = expr
  }
  return { map, skipped }
}

/** Every code an expression mentions. */
export function exprCodes(e: PrereqExpr): string[] {
  if (typeof e === 'string') return [e]
  if ('all' in e) return e.all.flatMap(exprCodes)
  if ('any' in e) return e.any.flatMap(exprCodes)
  return [e.code]
}

/** "CDS 230 C 이상 · MATH 203 C 이상" (ko) / "CDS 230 C+ · ..." (en): a prerequisite expression in plain words. */
export function prereqText(e: PrereqExpr, ko: boolean, top = true): string {
  if (typeof e === 'string') return e
  if ('code' in e) return e.minGrade && e.minGrade !== 'D' ? `${e.code} ${ko ? `${e.minGrade} 이상` : `≥${e.minGrade}`}` : e.code
  if ('all' in e) return e.all.map((x) => prereqText(x, ko, false)).join(' · ')
  // a long list (e.g. any Mason Core literature course): two examples and the count
  const parts = e.any.map((x) => prereqText(x, ko, false))
  const any = parts.length > 5 ? (ko ? `${parts.slice(0, 2).join(' · ')} 등 ${parts.length}과목 중 하나` : `one of ${parts.length} (e.g. ${parts.slice(0, 2).join(', ')})`) : parts.join(ko ? ' 또는 ' : ' or ')
  return top ? any : `(${any})`
}
