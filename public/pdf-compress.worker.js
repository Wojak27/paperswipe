/**
 * PDF Compression Web Worker
 *
 * Uses Ghostscript WASM for professional-grade PDF compression.
 * Runs in a separate thread to avoid blocking the main UI.
 *
 * Compression preserves text selectability.
 */

// Ghostscript WASM will be loaded dynamically
let gsModule = null;
let gsInitializing = false;
let gsInitPromise = null;

// Ghostscript WASM CDN URL (pre-compiled by ochachacha)
const GS_WASM_URL = 'https://nickarino.github.io/gs-wasm/gs.js';

/**
 * Initialize Ghostscript WASM module
 */
async function initGhostscript() {
  if (gsModule) return gsModule;
  if (gsInitPromise) return gsInitPromise;

  gsInitializing = true;
  gsInitPromise = (async () => {
    try {
      // Import the Ghostscript module
      importScripts(GS_WASM_URL);

      // Wait for module to be ready
      gsModule = await self.createGS();
      return gsModule;
    } catch (error) {
      console.error('Failed to load Ghostscript WASM:', error);
      throw error;
    } finally {
      gsInitializing = false;
    }
  })();

  return gsInitPromise;
}

/**
 * Run Ghostscript command
 */
async function runGhostscript(inputData, pdfSettings = 'ebook') {
  const gs = await initGhostscript();

  // Write input file to virtual filesystem
  gs.FS.writeFile('/input.pdf', inputData);

  // Run Ghostscript with compression settings
  // -sDEVICE=pdfwrite: Output as PDF
  // -dCompatibilityLevel=1.4: PDF 1.4 compatibility
  // -dPDFSETTINGS: Compression preset (screen/ebook/printer/prepress)
  // -dNOPAUSE -dQUIET -dBATCH: Non-interactive mode
  const args = [
    '-sDEVICE=pdfwrite',
    '-dCompatibilityLevel=1.4',
    `-dPDFSETTINGS=/${pdfSettings}`,
    '-dNOPAUSE',
    '-dQUIET',
    '-dBATCH',
    '-dAutoRotatePages=/None',
    '-sOutputFile=/output.pdf',
    '/input.pdf',
  ];

  try {
    gs.callMain(args);

    // Read output file
    const outputData = gs.FS.readFile('/output.pdf');

    // Cleanup
    gs.FS.unlink('/input.pdf');
    gs.FS.unlink('/output.pdf');

    return outputData;
  } catch (error) {
    // Cleanup on error
    try {
      gs.FS.unlink('/input.pdf');
    } catch {}
    try {
      gs.FS.unlink('/output.pdf');
    } catch {}
    throw error;
  }
}

/**
 * Handle messages from main thread
 */
self.onmessage = async function (event) {
  const { type, data, id } = event.data;

  switch (type) {
    case 'init':
      try {
        await initGhostscript();
        self.postMessage({ type: 'init-complete', id });
      } catch (error) {
        self.postMessage({
          type: 'init-error',
          id,
          error: error.message,
        });
      }
      break;

    case 'compress':
      try {
        const { inputData, level } = data;
        const startTime = performance.now();

        // Report progress
        self.postMessage({ type: 'progress', id, progress: 10 });

        // Run compression
        const outputData = await runGhostscript(inputData, level);

        const processingTimeMs = performance.now() - startTime;

        self.postMessage({
          type: 'compress-complete',
          id,
          result: {
            outputData,
            originalSize: inputData.length,
            compressedSize: outputData.length,
            compressionRatio: outputData.length / inputData.length,
            processingTimeMs,
          },
        });
      } catch (error) {
        self.postMessage({
          type: 'compress-error',
          id,
          error: error.message,
        });
      }
      break;

    case 'check':
      // Check if Ghostscript is available
      try {
        await initGhostscript();
        self.postMessage({ type: 'check-complete', id, available: true });
      } catch {
        self.postMessage({ type: 'check-complete', id, available: false });
      }
      break;

    default:
      self.postMessage({
        type: 'error',
        id,
        error: `Unknown message type: ${type}`,
      });
  }
};
