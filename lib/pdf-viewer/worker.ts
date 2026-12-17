/**
 * The pdf.js worker, served from our own origin.
 *
 * The bundler emits pdfjs-dist's worker as a hashed, immutable static asset.
 * (Without an explicit workerSrc, react-pdf-highlighter-plus's PdfLoader points
 * pdf.js at unpkg.com: a third-party download on every cold load, and a reader
 * that cannot open anything if that CDN is slow or blocked.)
 */
export const PDF_WORKER_SRC =
  typeof window === 'undefined'
    ? ''
    : new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();

let warmed = false;

/** Pull the worker script into the HTTP cache ahead of the first document. */
export function warmPdfWorker(): void {
  if (warmed || !PDF_WORKER_SRC) return;
  warmed = true;
  fetch(PDF_WORKER_SRC).catch(() => {
    warmed = false;
  });
}
