/** Small shared helpers for the text parsers. */

/** Split raw text into trimmed, non-empty lines; drops PDF page markers and control characters. */
export function toLines(text: string): string[] {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200D\u2060\uFEFF\uE000-\uF8FF]/g, '')
    .split('\n')
    .map((l) => l.replace(/[ \t\u00A0]+/g, ' ').trim())
    .filter((l) => l !== '' && l !== '<page>')
}

export function splitCells(line: string): string[] {
  return line
    .split('|')
    .map((c) => c.trim())
    .filter((c) => c !== '')
}

/** Normalises "cds  101" or "CDS101" to "CDS 101". Returns null if it is not a course code. */
export function normalizeCode(raw: string): string | null {
  const m = /^([A-Za-z]{2,5})\s*([A-Za-z]?\d{3}[A-Za-z]?)$/.exec(raw.trim())
  if (!m) return null
  return `${(m[1] ?? '').toUpperCase()} ${(m[2] ?? '').toUpperCase()}`
}

export const CODE_RE_SRC = '[A-Z]{2,5} [A-Z]?\\d{3}[A-Z]?'

export function toNumber(s: string | undefined): number | undefined {
  if (s === undefined) return undefined
  const t = s.replace(/,/g, '').trim()
  if (!/^-?\d+(\.\d+)?$/.test(t)) return undefined
  return Number(t)
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100
}

export function uniq<T>(xs: readonly T[]): T[] {
  return [...new Set(xs)]
}

export function pushUnique(arr: string[], value: string | undefined): void {
  if (value && !arr.includes(value)) arr.push(value)
}
