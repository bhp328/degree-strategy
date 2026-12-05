import { describe, expect, it } from 'vitest'
import { MAX_PDF_BYTES, PdfError, readPdfDocument, validatePdfBytes, type PdfDocumentLike } from './pdfCore.ts'
import { itemsToLines, joinPages } from './pdfLines.ts'

const item = (str: string, x: number, y: number, width = str.length * 5) => ({ str, transform: [1, 0, 0, 1, x, y], width })

function fakeDoc(pages: ReturnType<typeof item>[][]): PdfDocumentLike {
  return {
    numPages: pages.length,
    getPage: async (n: number) => ({ getTextContent: async () => ({ items: pages[n - 1] ?? [] }) }),
  }
}

describe('itemsToLines', () => {
  it('groups by y with tolerance, sorts left to right, joins cells with " | "', () => {
    const lines = itemsToLines([
      item('Grade', 300, 700.4),
      item('CDS', 10, 700),
      item('Title text', 120, 699.2),
      item('Next line', 10, 680),
    ])
    expect(lines).toEqual(['CDS | Title text | Grade', 'Next line'])
  })
  it('orders lines top to bottom', () => {
    expect(itemsToLines([item('bottom', 0, 10), item('top', 0, 500)])).toEqual(['top', 'bottom'])
  })
  it('ignores whitespace-only, zero-width and private-use glyph items', () => {
    expect(itemsToLines([item('  ', 0, 5), item('​', 5, 5), item('', 9, 5), item('Keep', 20, 5)])).toEqual(['Keep'])
  })
  it('glues touching fragments', () => {
    expect(itemsToLines([item('A', 10, 5, 6), item('B', 16.2, 5, 6)])).toEqual(['A B'])
  })
  it('joinPages inserts page markers', () => {
    expect(joinPages([['a'], ['b']])).toBe('a\n<page>\nb')
  })
})

describe('readPdfDocument', () => {
  it('extracts text for a text PDF', async () => {
    const r = await readPdfDocument(fakeDoc([[item('Unofficial Academic Transcript of a student with enough text', 0, 100)]]))
    expect(r.noText).toBe(false)
    expect(r.pages).toBe(1)
    expect(r.text).toContain('Unofficial Academic Transcript')
  })
  it('flags scanned PDFs (no text items)', async () => {
    const r = await readPdfDocument(fakeDoc([[], []]))
    expect(r.noText).toBe(true)
    expect(r.charCount).toBe(0)
  })
  it('rejects more than 30 pages', async () => {
    const doc = fakeDoc(Array.from({ length: 31 }, () => []))
    await expect(readPdfDocument(doc)).rejects.toMatchObject({ code: 'too-many-pages' })
  })
})

describe('validatePdfBytes', () => {
  const enc = (s: string) => new TextEncoder().encode(s)
  it('accepts a PDF header', () => expect(() => validatePdfBytes(enc('%PDF-1.7\n...'))).not.toThrow())
  it('rejects non-PDF, empty and oversized input', () => {
    expect(() => validatePdfBytes(enc('hello world'))).toThrow(PdfError)
    expect(() => validatePdfBytes(new Uint8Array(0))).toThrow(PdfError)
    expect(() => validatePdfBytes(new Uint8Array(MAX_PDF_BYTES + 1))).toThrow(PdfError)
  })
})
