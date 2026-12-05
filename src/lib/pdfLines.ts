/**
 * Pure text-item -> line grouping for PDF.js output. No pdfjs import here so it is
 * usable from Node scripts and unit tests.
 */

export interface PdfTextItemLike {
  str?: string
  /** PDF.js transform matrix: [a, b, c, d, e(x), f(y)] */
  transform?: number[]
  width?: number
}

export const LINE_SEPARATOR = ' | '

/** Items whose baselines differ by at most this many PDF units are on the same line. */
const Y_TOLERANCE = 2.5
/** Horizontal gap (PDF units) below which two items are glued without a separator. */
const GLUE_GAP = 1.2

interface Placed {
  str: string
  x: number
  y: number
  w: number
}

/** Group text items of ONE page into lines, top to bottom, left to right. */
export function itemsToLines(items: readonly PdfTextItemLike[]): string[] {
  const placed: Placed[] = []
  for (const it of items) {
    const str = typeof it.str === 'string' ? it.str.replace(/[\u200B-\u200D\u2060\uFEFF\uE000-\uF8FF]/g, '') : ''
    if (!str.trim() || !it.transform || it.transform.length < 6) continue
    placed.push({
      str: str.replace(/\s+/g, ' ').trim(),
      x: it.transform[4] ?? 0,
      y: it.transform[5] ?? 0,
      w: typeof it.width === 'number' ? it.width : 0,
    })
  }
  // Cluster by y (descending): a new row begins when y drops by more than the tolerance
  placed.sort((a, b) => b.y - a.y || a.x - b.x)
  const rows: Placed[][] = []
  let rowY = Number.NaN
  for (const p of placed) {
    const last = rows[rows.length - 1]
    if (last && Math.abs(rowY - p.y) <= Y_TOLERANCE) {
      last.push(p)
    } else {
      rows.push([p])
      rowY = p.y
    }
  }
  return rows.map((row) => {
    row.sort((a, b) => a.x - b.x)
    let out = ''
    let prev: Placed | undefined
    for (const p of row) {
      if (prev === undefined) out = p.str
      else {
        const gap = p.x - (prev.x + prev.w)
        out += (prev.w > 0 && gap < GLUE_GAP ? ' ' : LINE_SEPARATOR) + p.str
      }
      prev = p
    }
    return out
  })
}

/** Page marker used between pages in the flat text so parsers can drop repeated headers. */
export const PAGE_MARKER = '<page>'

export function joinPages(pages: readonly (readonly string[])[]): string {
  return pages.map((p) => p.join('\n')).join(`\n${PAGE_MARKER}\n`)
}
