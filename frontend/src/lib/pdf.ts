import { AnnotationMode, getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { createCanvas, toJpeg, UnusableFileError } from './image';

GlobalWorkerOptions.workerSrc = workerUrl;

const MAX_BYTES = 30 * 1024 * 1024;
const PAGE_WIDTH = 1600;

export interface PdfPage {
  dataUrl: string;
  pageText: string;
}

/**
 * PDF を 1 ページずつ画像にする。コメント（注釈）・作成者名・添付ファイルは画像に残らない。
 * ページ内の文字は、査読のためだけに取り出す。
 */
export async function pdfToPages(file: Blob, maxPages: number): Promise<PdfPage[]> {
  if (file.size > MAX_BYTES) throw new UnusableFileError('size');
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const pdf = await task.promise;
    if (pdf.numPages > maxPages) throw new UnusableFileError('pages');
    const pages: PdfPage[] = [];
    for (let number = 1; number <= pdf.numPages; number += 1) {
      const page = await pdf.getPage(number);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: PAGE_WIDTH / Math.max(base.width, base.height) });
      const { canvas } = createCanvas(viewport.width, viewport.height);
      await page.render({ canvas, viewport, annotationMode: AnnotationMode.DISABLE }).promise;
      const text = await page.getTextContent();
      const pageText = text.items
        .map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : '') : ''))
        .join('');
      pages.push({ dataUrl: toJpeg(canvas), pageText });
    }
    return pages;
  } catch (error) {
    if (error instanceof UnusableFileError) throw error;
    throw new UnusableFileError('pdf');
  } finally {
    await task.destroy();
  }
}
