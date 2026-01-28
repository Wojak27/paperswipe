/**
 * Client-side PDF utilities for compression, hashing, and validation
 */

const MAX_FILE_SIZE = 4 * 1024 * 1024; // 4MB (Vercel serverless limit)
const MAX_ORIGINAL_SIZE = 50 * 1024 * 1024; // 50MB max original file size for compression
const COMPRESSION_DPI = 150; // DPI for rendered pages (150 is good for reading)
const JPEG_QUALITY = 0.75; // JPEG quality (0.75 = good balance of quality/size)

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
 * Validate a PDF file before compression
 * Allows larger files since compression will reduce size
 */
export function validatePDF(file: File): ValidationResult {
  // Check file size - allow up to 50MB since we'll compress it
  if (file.size > MAX_ORIGINAL_SIZE) {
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
 * Compress a PDF by rendering pages to JPEG images and rebuilding
 * This is similar to what smallpdf.com does - aggressive but effective
 * Falls back to basic compression if image-based compression fails
 */
export async function compressPDF(file: File): Promise<CompressionResult> {
  const arrayBuffer = await file.arrayBuffer();
  const originalSize = arrayBuffer.byteLength;

  // Skip compression for very large files (would take too long)
  if (originalSize > MAX_ORIGINAL_SIZE) {
    return {
      blob: file,
      originalSize,
      compressedSize: originalSize,
      compressionRatio: 1,
    };
  }

  try {
    // Try aggressive image-based compression first
    const aggressiveResult = await compressPDFAggressive(arrayBuffer, originalSize);

    // If aggressive compression worked and is smaller, use it
    if (aggressiveResult && aggressiveResult.compressedSize < originalSize) {
      return aggressiveResult;
    }

    // Fall back to basic compression
    return await compressPDFBasic(arrayBuffer, originalSize, file);
  } catch (error) {
    console.warn('Aggressive compression failed, trying basic:', error);
    try {
      return await compressPDFBasic(arrayBuffer, originalSize, file);
    } catch {
      return {
        blob: file,
        originalSize,
        compressedSize: originalSize,
        compressionRatio: 1,
      };
    }
  }
}

/**
 * Aggressive compression: render pages to JPEG and rebuild PDF
 * This loses text selectability but dramatically reduces file size
 */
async function compressPDFAggressive(
  arrayBuffer: ArrayBuffer,
  originalSize: number
): Promise<CompressionResult | null> {
  const pdfjs = await import('pdfjs-dist');
  const { PDFDocument } = await import('pdf-lib');

  // Set worker path
  if (typeof window !== 'undefined') {
    pdfjs.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.mjs`;
  }

  const pdf = await pdfjs.getDocument({ data: new Uint8Array(arrayBuffer) }).promise;
  const numPages = pdf.numPages;

  // Create new PDF document
  const newPdfDoc = await PDFDocument.create();

  for (let i = 1; i <= numPages; i++) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale: COMPRESSION_DPI / 72 }); // 72 is PDF default DPI

    // Create canvas for rendering
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d');

    if (!ctx) {
      throw new Error('Failed to get canvas context');
    }

    // Render page to canvas
    await page.render({
      canvasContext: ctx,
      viewport: viewport,
    }).promise;

    // Convert to JPEG with compression
    const jpegDataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
    const jpegBase64 = jpegDataUrl.split(',')[1];
    const jpegBytes = Uint8Array.from(atob(jpegBase64), c => c.charCodeAt(0));

    // Embed image in new PDF
    const image = await newPdfDoc.embedJpg(jpegBytes);

    // Add page with same dimensions as original (in points, not pixels)
    const originalViewport = page.getViewport({ scale: 1 });
    const newPage = newPdfDoc.addPage([originalViewport.width, originalViewport.height]);

    // Draw image to fill page
    newPage.drawImage(image, {
      x: 0,
      y: 0,
      width: originalViewport.width,
      height: originalViewport.height,
    });

    // Clean up
    canvas.width = 0;
    canvas.height = 0;
  }

  // Save with maximum compression
  const compressedBytes = await newPdfDoc.save({
    useObjectStreams: true,
    addDefaultPage: false,
  });

  const compressedBlob = new Blob([new Uint8Array(compressedBytes)], { type: 'application/pdf' });
  const compressedSize = compressedBytes.length;

  return {
    blob: compressedBlob,
    originalSize,
    compressedSize,
    compressionRatio: compressedSize / originalSize,
  };
}

/**
 * Basic compression: uses pdf-lib to optimize without re-rendering
 * Preserves text selectability but less aggressive
 */
async function compressPDFBasic(
  arrayBuffer: ArrayBuffer,
  originalSize: number,
  originalFile: File
): Promise<CompressionResult> {
  const { PDFDocument, PDFName, PDFDict } = await import('pdf-lib');

  const pdfDoc = await PDFDocument.load(arrayBuffer, {
    ignoreEncryption: true,
    updateMetadata: false,
  });

  // Remove document metadata to save space
  try {
    const infoDict = pdfDoc.context.trailerInfo.Info;
    if (infoDict) {
      const info = pdfDoc.context.lookup(infoDict);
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
    pdfDoc.catalog.delete(PDFName.of('Metadata'));
  } catch {
    // Ignore XMP removal errors
  }

  // Save with compression options
  const compressedBytes = await pdfDoc.save({
    useObjectStreams: true,
    addDefaultPage: false,
  });

  const compressedBlob = new Blob([new Uint8Array(compressedBytes)], { type: 'application/pdf' });
  const compressedSize = compressedBytes.length;

  // Only return compressed version if it's actually smaller
  if (compressedSize >= originalSize) {
    return {
      blob: originalFile,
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
 * Extract text from the first few pages of a PDF to check for title
 * Uses pdf.js for text extraction
 */
export async function extractPdfText(file: File, maxPages: number = 3): Promise<string> {
  try {
    const pdfjs = await import('pdfjs-dist');

    // Set worker path - use CDN to match AnnotatedPdfViewer.tsx
    if (typeof window !== 'undefined') {
      pdfjs.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.mjs`;
    }

    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjs.getDocument({ data: new Uint8Array(arrayBuffer) }).promise;

    let text = '';
    const pagesToCheck = Math.min(pdf.numPages, maxPages);

    for (let i = 1; i <= pagesToCheck; i++) {
      const page = await pdf.getPage(i);
      const textContent = await page.getTextContent();
      const pageText = textContent.items
        .map(item => ('str' in item ? (item as { str: string }).str : ''))
        .join(' ');
      text += pageText + ' ';
    }

    return text;
  } catch (error) {
    console.warn('Failed to extract PDF text:', error);
    return '';
  }
}

/**
 * Check if a PDF likely contains a specific title
 * Uses fuzzy matching to account for formatting differences
 */
export function checkTitleInText(text: string, title: string): {
  found: boolean;
  confidence: 'high' | 'medium' | 'low' | 'none';
} {
  if (!text || !title) {
    return { found: false, confidence: 'none' };
  }

  // Normalize both strings: lowercase, remove extra spaces, normalize unicode
  const normalizeString = (str: string) =>
    str.toLowerCase()
      .replace(/\s+/g, ' ')
      .replace(/[^\w\s]/g, '')
      .trim();

  const normalizedText = normalizeString(text);
  const normalizedTitle = normalizeString(title);

  // Exact match (high confidence)
  if (normalizedText.includes(normalizedTitle)) {
    return { found: true, confidence: 'high' };
  }

  // Check if most words from the title appear in sequence (medium confidence)
  const titleWords = normalizedTitle.split(' ').filter(w => w.length > 2);
  const significantWords = titleWords.filter(w => w.length > 4); // Focus on longer words

  if (significantWords.length > 0) {
    const foundWords = significantWords.filter(word => normalizedText.includes(word));
    const foundRatio = foundWords.length / significantWords.length;

    if (foundRatio >= 0.8) {
      return { found: true, confidence: 'medium' };
    }

    if (foundRatio >= 0.5) {
      return { found: true, confidence: 'low' };
    }
  }

  return { found: false, confidence: 'none' };
}

/**
 * Validate that a PDF contains the expected work title
 */
export async function validatePdfTitle(
  file: File,
  expectedTitle: string
): Promise<{
  containsTitle: boolean;
  confidence: 'high' | 'medium' | 'low' | 'none';
  extractedText?: string;
}> {
  const text = await extractPdfText(file, 2); // Check first 2 pages
  const result = checkTitleInText(text, expectedTitle);

  return {
    containsTitle: result.found,
    confidence: result.confidence,
    extractedText: text.substring(0, 500), // Return snippet for debugging
  };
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
  const hash = await hashPDF(blob);

  return {
    blob,
    hash,
    originalSize,
    compressedSize,
    compressionRatio,
  };
}
