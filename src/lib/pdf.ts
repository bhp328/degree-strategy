import { MAX_PDF_BYTES, PdfError, readPdfDocument, validatePdfBytes, type PdfDocumentLike, type PdfTextResult } from './pdfCore.ts'

export * from './pdfCore.ts'

/**
 * Browser entry point. pdfjs-dist and its worker are imported lazily so that unit tests and
 * non-PDF code paths never load them. All processing stays in the browser.
 */
export async function extractPdfText(file: File): Promise<PdfTextResult> {
  if (!file || file.size === 0) throw new PdfError('empty', 'The file is empty.')
  if (file.size > MAX_PDF_BYTES) throw new PdfError('too-large', 'The file is larger than 12 MiB.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  validatePdfBytes(bytes)

  const pdfjs = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default

  const loading = pdfjs.getDocument({ data: bytes, useWasm: false, disableFontFace: true })
  try {
    const doc = await loading.promise
    const result = await readPdfDocument(doc as unknown as PdfDocumentLike)
    if (result.noText) {
      throw new PdfError('no-text', 'No selectable text found. The PDF looks scanned or is an image.')
    }
    return result
  } catch (e) {
    if (e instanceof PdfError) throw e
    const name = (e as { name?: string } | null)?.name
    if (name === 'PasswordException') throw new PdfError('encrypted', 'The PDF is password protected.')
    throw new PdfError('read-failed', 'The PDF could not be read.')
  } finally {
    await loading.destroy()
  }
}
