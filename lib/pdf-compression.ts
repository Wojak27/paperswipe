/**
 * PDF compression utilities
 *
 * Provides text-preserving compression using:
 * 1. pdf-lib optimization (metadata removal, object streams)
 * 2. Optional Ghostscript WASM for maximum compression
 *
 * All compression methods preserve text selectability.
 */

import { PDFDocument, PDFName, PDFDict } from 'pdf-lib';

export type CompressionLevel = 'screen' | 'ebook' | 'printer' | 'prepress';

export interface CompressionOptions {
  /** Compression quality preset */
  level: CompressionLevel;
  /** Remove document metadata (title, author, etc.) */
  removeMetadata?: boolean;
  /** Remove XMP metadata */
  removeXmpMetadata?: boolean;
}

export interface CompressionResult {
  blob: Blob;
  originalSize: number;
  compressedSize: number;
  compressionRatio: number;
  processingTimeMs: number;
  method: 'pdf-lib' | 'ghostscript-wasm';
}

// Ghostscript compression quality presets (matching gs -dPDFSETTINGS)
// screen: 72 dpi, lowest quality, smallest size
// ebook: 150 dpi, medium quality (default)
// printer: 300 dpi, high quality
// prepress: 300 dpi, highest quality, color preservation
export const COMPRESSION_DESCRIPTIONS: Record<CompressionLevel, string> = {
  screen: 'Screen quality (72 dpi) - Smallest file size',
  ebook: 'E-book quality (150 dpi) - Good balance',
  printer: 'Print quality (300 dpi) - High quality',
  prepress: 'Prepress quality - Best quality, largest size',
};

/**
 * Remove metadata from PDF document
 */
function removeMetadataFromPdf(pdfDoc: PDFDocument): void {
  try {
    // Remove document info dictionary entries
    const infoDict = pdfDoc.context.trailerInfo.Info;
    if (infoDict) {
      const info = pdfDoc.context.lookup(infoDict);
      if (info instanceof PDFDict) {
        // Clear common metadata fields
        const metadataKeys = [
          'Title', 'Author', 'Subject', 'Keywords', 'Creator',
          'Producer', 'CreationDate', 'ModDate'
        ];
        for (const key of metadataKeys) {
          info.delete(PDFName.of(key));
        }
      }
    }
  } catch (error) {
    console.warn('Failed to remove metadata:', error);
  }
}

/**
 * Remove XMP metadata stream from PDF
 */
function removeXmpMetadata(pdfDoc: PDFDocument): void {
  try {
    const catalog = pdfDoc.catalog;
    if (catalog) {
      // Remove Metadata entry from catalog
      catalog.delete(PDFName.of('Metadata'));
    }
  } catch (error) {
    console.warn('Failed to remove XMP metadata:', error);
  }
}

/**
 * Compress PDF using pdf-lib
 *
 * This provides basic optimization:
 * - Object stream compression (zlib deflate)
 * - Optional metadata removal
 *
 * Text remains fully selectable.
 */
export async function compressPdfWithPdfLib(
  file: File,
  options: CompressionOptions = { level: 'ebook' }
): Promise<CompressionResult> {
  const startTime = performance.now();
  const originalSize = file.size;

  const arrayBuffer = await file.arrayBuffer();

  try {
    const pdfDoc = await PDFDocument.load(arrayBuffer, {
      ignoreEncryption: true,
      updateMetadata: false,
    });

    // Remove metadata if requested
    if (options.removeMetadata !== false) {
      removeMetadataFromPdf(pdfDoc);
    }

    if (options.removeXmpMetadata !== false) {
      removeXmpMetadata(pdfDoc);
    }

    // Save with compression
    const compressedBytes = await pdfDoc.save({
      useObjectStreams: true, // Enables zlib compression of PDF objects
      addDefaultPage: false,
    });

    const compressedSize = compressedBytes.length;
    const processingTimeMs = performance.now() - startTime;

    // Only return compressed version if it's smaller
    if (compressedSize >= originalSize) {
      return {
        blob: file,
        originalSize,
        compressedSize: originalSize,
        compressionRatio: 1,
        processingTimeMs,
        method: 'pdf-lib',
      };
    }

    return {
      blob: new Blob([new Uint8Array(compressedBytes)], { type: 'application/pdf' }),
      originalSize,
      compressedSize,
      compressionRatio: compressedSize / originalSize,
      processingTimeMs,
      method: 'pdf-lib',
    };
  } catch (error) {
    console.warn('PDF compression failed:', error);
    return {
      blob: file,
      originalSize,
      compressedSize: originalSize,
      compressionRatio: 1,
      processingTimeMs: performance.now() - startTime,
      method: 'pdf-lib',
    };
  }
}

/**
 * Check if Ghostscript WASM is available
 */
export function isGhostscriptWasmAvailable(): boolean {
  // Check if the gs.wasm module is loaded
  return typeof (globalThis as { gs?: unknown }).gs !== 'undefined';
}

/**
 * Compress PDF using Ghostscript WASM (if available)
 *
 * This provides professional-grade compression:
 * - Image downsampling and recompression
 * - Font subsetting
 * - Stream optimization
 *
 * Text remains fully selectable.
 *
 * Note: Requires gs.wasm to be loaded separately.
 */
export async function compressPdfWithGhostscript(
  file: File,
  options: CompressionOptions = { level: 'ebook' }
): Promise<CompressionResult> {
  const startTime = performance.now();
  const originalSize = file.size;

  // Check if Ghostscript WASM is available
  const gs = (globalThis as { gs?: GhostscriptModule }).gs;
  if (!gs) {
    console.warn('Ghostscript WASM not available, falling back to pdf-lib');
    return compressPdfWithPdfLib(file, options);
  }

  try {
    const arrayBuffer = await file.arrayBuffer();
    const inputData = new Uint8Array(arrayBuffer);

    // Run Ghostscript compression
    const outputData = await gs.compress(inputData, {
      pdfSettings: options.level,
      compatibilityLevel: '1.4',
    });

    const compressedSize = outputData.length;
    const processingTimeMs = performance.now() - startTime;

    // Only return compressed version if it's smaller
    if (compressedSize >= originalSize) {
      return {
        blob: file,
        originalSize,
        compressedSize: originalSize,
        compressionRatio: 1,
        processingTimeMs,
        method: 'ghostscript-wasm',
      };
    }

    return {
      blob: new Blob([new Uint8Array(outputData)], { type: 'application/pdf' }),
      originalSize,
      compressedSize,
      compressionRatio: compressedSize / originalSize,
      processingTimeMs,
      method: 'ghostscript-wasm',
    };
  } catch (error) {
    console.warn('Ghostscript compression failed, falling back to pdf-lib:', error);
    return compressPdfWithPdfLib(file, options);
  }
}

// Type for Ghostscript WASM module
interface GhostscriptModule {
  compress(
    input: Uint8Array,
    options: {
      pdfSettings: CompressionLevel;
      compatibilityLevel: string;
    }
  ): Promise<Uint8Array>;
}

/**
 * Main compression function - uses best available method
 */
export async function compressPdf(
  file: File,
  options: CompressionOptions = { level: 'ebook' }
): Promise<CompressionResult> {
  // Try Ghostscript WASM first for best compression
  if (isGhostscriptWasmAvailable()) {
    return compressPdfWithGhostscript(file, options);
  }

  // Fall back to pdf-lib
  return compressPdfWithPdfLib(file, options);
}

/**
 * Format file size for display
 */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Format compression ratio as percentage
 */
export function formatCompressionRatio(ratio: number): string {
  const percentage = Math.round(ratio * 100);
  if (percentage >= 100) return 'No compression';
  return `${percentage}% of original`;
}
