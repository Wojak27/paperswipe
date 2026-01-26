/**
 * Client-side PDF utilities for compression, hashing, and validation
 */

const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export interface CompressionResult {
  blob: Blob;
  originalSize: number;
  compressedSize: number;
  compressionRatio: number;
}

/**
 * Validate a PDF file before upload
 */
export function validatePDF(file: File): ValidationResult {
  // Check file size
  if (file.size > MAX_FILE_SIZE) {
    return {
      valid: false,
      error: `File is too large (${Math.round(file.size / 1024 / 1024)}MB). Maximum size is 50MB.`,
    };
  }

  // Check file type
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    return {
      valid: false,
      error: 'File must be a PDF.',
    };
  }

  return { valid: true };
}

/**
 * Compress a PDF file using pdf-lib
 * Uses object streams for better compression
 */
export async function compressPDF(file: File): Promise<CompressionResult> {
  const { PDFDocument } = await import('pdf-lib');

  const arrayBuffer = await file.arrayBuffer();
  const originalSize = arrayBuffer.byteLength;

  try {
    // Load the PDF
    const pdfDoc = await PDFDocument.load(arrayBuffer, {
      ignoreEncryption: true, // Try to load encrypted PDFs
    });

    // Save with compression options
    const compressedBytes = await pdfDoc.save({
      useObjectStreams: true, // Better compression
      addDefaultPage: false,
    });

    const compressedBlob = new Blob([compressedBytes], { type: 'application/pdf' });
    const compressedSize = compressedBytes.length;

    return {
      blob: compressedBlob,
      originalSize,
      compressedSize,
      compressionRatio: compressedSize / originalSize,
    };
  } catch (error) {
    // If compression fails (e.g., encrypted PDF), return original
    console.warn('PDF compression failed, using original file:', error);
    return {
      blob: file,
      originalSize,
      compressedSize: originalSize,
      compressionRatio: 1,
    };
  }
}

/**
 * Generate SHA-256 hash of a Blob using Web Crypto API
 */
export async function hashPDF(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);

  // Convert to hex string
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');

  return hashHex;
}

/**
 * Check if a file is a valid PDF by reading magic bytes
 */
export async function isPDF(file: File): Promise<boolean> {
  const buffer = await file.slice(0, 5).arrayBuffer();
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
 * Process a PDF file: validate, compress, and hash
 * Returns the processed blob and metadata
 */
export async function processPDF(file: File): Promise<{
  blob: Blob;
  hash: string;
  originalSize: number;
  compressedSize: number;
  compressionRatio: number;
}> {
  // Validate
  const validation = validatePDF(file);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  // Verify it's actually a PDF
  const isPdf = await isPDF(file);
  if (!isPdf) {
    throw new Error('File does not appear to be a valid PDF.');
  }

  // Compress
  const { blob, originalSize, compressedSize, compressionRatio } = await compressPDF(file);

  // Hash the compressed blob
  const hash = await hashPDF(blob);

  return {
    blob,
    hash,
    originalSize,
    compressedSize,
    compressionRatio,
  };
}
