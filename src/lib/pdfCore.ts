import { itemsToLines, joinPages, type PdfTextItemLike } from './pdfLines.ts'

export const MAX_PDF_PAGES = 30
export const MAX_PDF_BYTES = 12 * 1024 * 1024
/** Fewer non-space characters than this in the whole document => treated as scanned/image-only. */
export const MIN_TEXT_CHARS = 40

export type PdfErrorCode = 'not-pdf' | 'too-large' | 'empty' | 'too-many-pages' | 'no-text' | 'encrypted' | 'read-failed'

export class PdfError extends Error {
  code: PdfErrorCode
  constructor(code: PdfErrorCode, message: string) {
    super(message)
    this.name = 'PdfError'
    this.code = code
  }
}

export interface PdfTextResult {
  /** Lines joined by "\n", cells of a line joined by " | ", pages separated by "<page>". */
  text: string
  pages: number
  lineCount: number
  /** Non-whitespace character count. */
  charCount: number
  /** True when the PDF has (almost) no extractable text, e.g. a scan or a screenshot. */
  noText: boolean
}

/** Structural subset of a pdfjs PDFDocumentProxy so this can be tested and used from Node. */
export interface PdfDocumentLike {
  numPages: number
  getPage(n: number): Promise<{
    getTextContent(): Promise<{ items: readonly unknown[] }>
    cleanup?: () => void
  }>
}

export async function readPdfDocument(doc: PdfDocumentLike): Promise<PdfTextResult> {
  if (doc.numPages > MAX_PDF_PAGES) {
    throw new PdfError('too-many-pages', `PDF has ${doc.numPages} pages (max ${MAX_PDF_PAGES}).`)
  }
  const pages: string[][] = []
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n)
    const content = await page.getTextContent()
    pages.push(itemsToLines(content.items as readonly PdfTextItemLike[]))
    page.cleanup?.()
  }
  const text = joinPages(pages)
  const charCount = text.replace(/<page>|\s|\|/g, '').length
  return {
    text,
    pages: doc.numPages,
    lineCount: pages.reduce((s, p) => s + p.length, 0),
    charCount,
    noText: charCount < MIN_TEXT_CHARS,
  }
}

/** Checks a file's size and "%PDF-" header before handing it to PDF.js. */
export function validatePdfBytes(bytes: Uint8Array): void {
  if (bytes.byteLength === 0) throw new PdfError('empty', 'The file is empty.')
  if (bytes.byteLength > MAX_PDF_BYTES) throw new PdfError('too-large', 'The file is larger than 12 MiB.')
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 1024))
  if (!head.includes('%PDF-')) throw new PdfError('not-pdf', 'This is not a PDF file.')
}
