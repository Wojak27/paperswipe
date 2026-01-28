// PDF compression and upload utility for the extension
// Uses pdf-lib for compression while preserving text selectability

const MAX_FILE_SIZE = 4 * 1024 * 1024; // 4MB (Vercel serverless limit)
const MAX_ORIGINAL_SIZE = 50 * 1024 * 1024; // 50MB max original file for compression

/**
 * Load pdf-lib dynamically
 * Uses the locally bundled version
 */
let pdfLibModule = null;
async function loadPdfLib() {
  if (pdfLibModule) return pdfLibModule;

  // Import from the local bundle
  const module = await import('./pdf-lib.esm.min.js');
  pdfLibModule = module;
  return module;
}

/**
 * Validate a PDF file/blob - allows larger files since we'll compress
 */
export function validatePdf(blob, filename = 'file.pdf') {
  if (blob.size > MAX_ORIGINAL_SIZE) {
    return {
      valid: false,
      error: `File is too large (${Math.round(blob.size / 1024 / 1024)}MB). Maximum size is 50MB.`,
    };
  }

  // Check filename extension
  if (filename && !filename.toLowerCase().endsWith('.pdf')) {
    return {
      valid: false,
      error: 'File must be a PDF.',
    };
  }

  return { valid: true };
}

/**
 * Check if data is a valid PDF by checking magic bytes
 */
export async function isPdf(blob) {
  const buffer = await blob.slice(0, 5).arrayBuffer();
  const bytes = new Uint8Array(buffer);

  // PDF magic bytes: %PDF-
  return (
    bytes[0] === 0x25 && // %
    bytes[1] === 0x50 && // P
    bytes[2] === 0x44 && // D
    bytes[3] === 0x46 && // F
    bytes[4] === 0x2D    // -
  );
}

/**
 * Compress a PDF blob while preserving text selectability
 * - Copies pages to new document (removes orphaned objects)
 * - Removes metadata
 * - Uses object streams for better compression
 */
export async function compressPdf(blob) {
  const arrayBuffer = await blob.arrayBuffer();
  const originalSize = arrayBuffer.byteLength;

  // Skip compression for very large files
  if (originalSize > MAX_ORIGINAL_SIZE) {
    return {
      blob: blob,
      originalSize,
      compressedSize: originalSize,
      compressionRatio: 1,
    };
  }

  try {
    const pdfLib = await loadPdfLib();
    const { PDFDocument, PDFName, PDFDict } = pdfLib;

    // Load original document
    const srcDoc = await PDFDocument.load(arrayBuffer, {
      ignoreEncryption: true,
      updateMetadata: false,
    });

    // Create new document and copy all pages
    // This removes orphaned objects and can reduce size
    const newDoc = await PDFDocument.create();
    const pageIndices = srcDoc.getPageIndices();
    const copiedPages = await newDoc.copyPages(srcDoc, pageIndices);

    for (const page of copiedPages) {
      newDoc.addPage(page);
    }

    // Remove document metadata
    try {
      const infoDict = newDoc.context.trailerInfo.Info;
      if (infoDict) {
        const info = newDoc.context.lookup(infoDict);
        if (info instanceof PDFDict) {
          const metadataKeys = [
            'Title', 'Author', 'Subject', 'Keywords', 'Creator',
            'Producer', 'CreationDate', 'ModDate'
          ];
          for (const key of metadataKeys) {
            info.delete(PDFName.of(key));
          }
        }
      }
    } catch {
      // Ignore metadata removal errors
    }

    // Remove XMP metadata
    try {
      newDoc.catalog.delete(PDFName.of('Metadata'));
    } catch {
      // Ignore XMP removal errors
    }

    // Save with maximum compression options
    const compressedBytes = await newDoc.save({
      useObjectStreams: true,
      addDefaultPage: false,
    });

    const compressedBlob = new Blob([new Uint8Array(compressedBytes)], { type: 'application/pdf' });
    const compressedSize = compressedBytes.length;

    console.log(`PDF compression: ${(originalSize / 1024).toFixed(1)}KB -> ${(compressedSize / 1024).toFixed(1)}KB (${((1 - compressedSize / originalSize) * 100).toFixed(1)}% reduction)`);

    // Only return compressed version if it's actually smaller
    if (compressedSize >= originalSize) {
      return {
        blob: blob,
        originalSize,
        compressedSize: originalSize,
        compressionRatio: 1,
      };
    }

    return {
      blob: compressedBlob,
      originalSize,
      compressedSize,
      compressionRatio: compressedSize / originalSize,
    };
  } catch (error) {
    console.warn('PDF compression failed:', error);
    return {
      blob: blob,
      originalSize,
      compressedSize: originalSize,
      compressionRatio: 1,
    };
  }
}

/**
 * Generate SHA-256 hash of a blob
 */
export async function hashPdf(blob) {
  const buffer = await blob.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);

  // Convert to hex string
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');

  return hashHex;
}

/**
 * Fetch a PDF from URL
 */
export async function fetchPdf(url) {
  const response = await fetch(url, {
    headers: {
      'Accept': 'application/pdf',
    },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch PDF: ${response.status}`);
  }

  const blob = await response.blob();

  // Verify it's a PDF
  const valid = await isPdf(blob);
  if (!valid) {
    throw new Error('Downloaded file is not a valid PDF');
  }

  return blob;
}

/**
 * Process a PDF: validate, compress, and hash
 * @param {Blob} blob - The PDF blob
 * @param {string} filename - Original filename (optional)
 * @returns {Promise<{blob: Blob, hash: string, originalSize: number, compressedSize: number, compressionRatio: number}>}
 */
export async function processPdf(blob, filename = 'paper.pdf') {
  // Validate
  const validation = validatePdf(blob, filename);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  // Verify it's actually a PDF
  const valid = await isPdf(blob);
  if (!valid) {
    throw new Error('File does not appear to be a valid PDF.');
  }

  // Compress
  const { blob: compressedBlob, originalSize, compressedSize, compressionRatio } = await compressPdf(blob);

  // Check if compressed size is within upload limit
  if (compressedSize > MAX_FILE_SIZE) {
    const originalMB = Math.round(originalSize / 1024 / 1024);
    const compressedMB = (compressedSize / 1024 / 1024).toFixed(1);
    throw new Error(
      `File is still too large after compression (${originalMB}MB → ${compressedMB}MB). ` +
      `Maximum upload size is 4MB. Try a shorter document or one with fewer images.`
    );
  }

  // Hash the compressed blob
  const hash = await hashPdf(compressedBlob);

  return {
    blob: compressedBlob,
    hash,
    originalSize,
    compressedSize,
    compressionRatio,
  };
}

/**
 * Fetch, process, and prepare a PDF for upload
 * @param {string} url - URL of the PDF to fetch
 * @returns {Promise<{blob: Blob, hash: string, originalSize: number, compressedSize: number, compressionRatio: number}>}
 */
export async function fetchAndProcessPdf(url) {
  const blob = await fetchPdf(url);
  return processPdf(blob);
}
