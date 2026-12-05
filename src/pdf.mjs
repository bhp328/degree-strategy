import {getDocument,GlobalWorkerOptions} from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {parseLines,pageLines} from './parse.mjs';

GlobalWorkerOptions.workerSrc=workerUrl;

export async function readPdf(file, expected) {
  if (!file || !['transcript','audit'].includes(expected)) throw new Error('wrong-document');
  if (!file.size || file.size > 12 * 1024 * 1024) throw new Error('file-size');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!new TextDecoder().decode(bytes.subarray(0,1024)).includes('%PDF-')) throw new Error('wrong-document');
  const loading = getDocument({data:bytes,isEvalSupported:false,useWasm:false,disableFontFace:true});
  try {
    const pdf = await loading.promise;
    if (pdf.numPages>30) throw new Error('page-limit');
    const lines = [];
    for (let number=1;number<=pdf.numPages;number++) {
      const page = await pdf.getPage(number);
      lines.push(...pageLines((await page.getTextContent()).items));
      page.cleanup();
    }
    return parseLines(lines,expected);
  } finally {
    await loading.destroy();
  }
}
