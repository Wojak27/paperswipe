/**
 * Client-side PDF utilities for compression, hashing, and validation
 *
 * Compression strategy (similar to smallpdf.com):
 * 1. Find all embedded images in the PDF
 * 2. Recompress images via Canvas API (downscale + JPEG compression)
 * 3. Replace original images with compressed versions
 * 4. Remove metadata and use object streams
 *
 * This preserves text selectability while achieving 60-90% size reduction.
 */

const MAX_FILE_SIZE = 4 * 1024 * 1024; // 4MB (Vercel serverless limit)
const MAX_ORIGINAL_SIZE = 50 * 1024 * 1024; // 50MB max original file size
const JPEG_QUALITY = 0.65; // JPEG quality for recompressed images
const MAX_IMAGE_DIMENSION = 1500; // Max width/height for images (pixels)
const MIN_IMAGE_SIZE_TO_COMPRESS = 50 * 1024; // Only compress images > 50KB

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
 * Compress a PDF while preserving text selectability
 * Recompresses embedded images via Canvas API for aggressive size reduction
 */
export async function compressPDF(file: File): Promise<CompressionResult> {
  const arrayBuffer = await file.arrayBuffer();
  const originalSize = arrayBuffer.byteLength;

  // Skip compression for very large files
  if (originalSize > MAX_ORIGINAL_SIZE) {
    return {
      blob: file,
      originalSize,
      compressedSize: originalSize,
      compressionRatio: 1,
    };
  }

  try {
    return await compressPDFWithImageRecompression(arrayBuffer, originalSize, file);
  } catch (error) {
    console.warn('Image recompression failed, trying basic compression:', error);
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
 * Aggressive PDF compression by recompressing embedded JPEG images
 * Preserves text selectability while achieving significant size reduction
 */
async function compressPDFWithImageRecompression(
  arrayBuffer: ArrayBuffer,
  originalSize: number,
  originalFile: File
): Promise<CompressionResult> {
  const { PDFDocument, PDFName, PDFDict, PDFRawStream } = await import('pdf-lib');

  // Load document
  const pdfDoc = await PDFDocument.load(arrayBuffer, {
    ignoreEncryption: true,
    updateMetadata: false,
  });

  // Find all image XObjects (JPEG images only for simplicity)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const jpegImages: Array<{ obj: any; streamData: Uint8Array }> = [];

  pdfDoc.context.enumerateIndirectObjects().forEach(([, obj]) => {
    if (obj instanceof PDFRawStream) {
      const subtype = obj.dict.get(PDFName.of('Subtype'));
      const filter = obj.dict.get(PDFName.of('Filter'));

      if (subtype?.toString() === '/Image' && filter?.toString().includes('DCTDecode')) {
        // Access contents through the getContents method or directly
        const streamData = (obj as unknown as { contents: Uint8Array }).contents ||
                          (obj as unknown as { getContents: () => Uint8Array }).getContents?.();
        if (streamData && streamData.length > MIN_IMAGE_SIZE_TO_COMPRESS) {
          jpegImages.push({ obj, streamData });
        }
      }
    }
  });

  let imagesProcessed = 0;
  let bytesSaved = 0;

  // Process each JPEG image
  for (const { obj, streamData } of jpegImages) {
    // Skip images with masks (complex to handle)
    const hasMask = obj.dict.has(PDFName.of('SMask')) || obj.dict.has(PDFName.of('Mask'));
    if (hasMask) continue;

    try {
      // Recompress the JPEG image
      const compressedImage = await recompressJpegImage(streamData);

      // Only use if significantly smaller (>20% reduction)
      if (compressedImage && compressedImage.length < streamData.length * 0.8) {
        // Embed new JPEG and get its properties
        const newImage = await pdfDoc.embedJpg(compressedImage);

        // Get the new image's internal reference
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const newImageRef = (newImage as any).ref;
        if (newImageRef) {
          const newImageObj = pdfDoc.context.lookup(newImageRef);

          if (newImageObj instanceof PDFRawStream) {
            // Replace the original stream contents with compressed data
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (obj as any).contents = (newImageObj as any).contents;

            // Copy dict entries from new image (preserves proper encoding)
            for (const [key, value] of newImageObj.dict.entries()) {
              obj.dict.set(key, value);
            }

            bytesSaved += streamData.length - compressedImage.length;
            imagesProcessed++;
          }
        }
      }
    } catch (e) {
      console.warn('Failed to recompress image:', e);
    }
  }

  // Remove document metadata
  try {
    const infoDict = pdfDoc.context.trailerInfo.Info;
    if (infoDict) {
      const info = pdfDoc.context.lookup(infoDict);
      if (info instanceof PDFDict) {
        const metadataKeys = ['Title', 'Author', 'Subject', 'Keywords', 'Creator', 'Producer', 'CreationDate', 'ModDate'];
        for (const key of metadataKeys) {
          info.delete(PDFName.of(key));
        }
      }
    }
  } catch { /* ignore */ }

  // Remove XMP metadata
  try {
    pdfDoc.catalog.delete(PDFName.of('Metadata'));
  } catch { /* ignore */ }

  // Save with compression
  const compressedBytes = await pdfDoc.save({
    useObjectStreams: true,
    addDefaultPage: false,
  });

  const compressedBlob = new Blob([new Uint8Array(compressedBytes)], { type: 'application/pdf' });
  const compressedSize = compressedBytes.length;

  console.log(`PDF compression: ${(originalSize / 1024).toFixed(1)}KB -> ${(compressedSize / 1024).toFixed(1)}KB (${((1 - compressedSize / originalSize) * 100).toFixed(1)}% reduction, ${imagesProcessed} images recompressed, ${(bytesSaved / 1024).toFixed(1)}KB saved from images)`);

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
 * Recompress a JPEG image via Canvas API
 * Downscales if too large and applies JPEG compression
 */
async function recompressJpegImage(streamData: Uint8Array): Promise<Uint8Array | null> {
  try {
    // Create blob from JPEG data
    const imageBlob = new Blob([new Uint8Array(streamData)], { type: 'image/jpeg' });

    // Load as ImageBitmap
    const imageBitmap = await createImageBitmap(imageBlob);

    // Calculate target dimensions (downscale if needed)
    let targetWidth = imageBitmap.width;
    let targetHeight = imageBitmap.height;

    if (targetWidth > MAX_IMAGE_DIMENSION || targetHeight > MAX_IMAGE_DIMENSION) {
      const scale = Math.min(MAX_IMAGE_DIMENSION / targetWidth, MAX_IMAGE_DIMENSION / targetHeight);
      targetWidth = Math.round(targetWidth * scale);
      targetHeight = Math.round(targetHeight * scale);
    }

    // Draw to canvas and export as JPEG with compression
    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(imageBitmap, 0, 0, targetWidth, targetHeight);

    const jpegDataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
    const jpegBase64 = jpegDataUrl.split(',')[1];
    const jpegBytes = Uint8Array.from(atob(jpegBase64), c => c.charCodeAt(0));

    // Clean up
    canvas.width = 0;
    canvas.height = 0;

    return jpegBytes;
  } catch (e) {
    console.warn('JPEG recompression error:', e);
    return null;
  }
}

/**
 * Basic PDF compression (fallback if image recompression fails)
 * Removes metadata and uses object streams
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

  // Remove document metadata
  try {
    const infoDict = pdfDoc.context.trailerInfo.Info;
    if (infoDict) {
      const info = pdfDoc.context.lookup(infoDict);
      if (info instanceof PDFDict) {
        const metadataKeys = ['Title', 'Author', 'Subject', 'Keywords', 'Creator', 'Producer', 'CreationDate', 'ModDate'];
        for (const key of metadataKeys) {
          info.delete(PDFName.of(key));
        }
      }
    }
  } catch { /* ignore */ }

  // Remove XMP metadata
  try {
    pdfDoc.catalog.delete(PDFName.of('Metadata'));
  } catch { /* ignore */ }

  // Save with compression
  const compressedBytes = await pdfDoc.save({
    useObjectStreams: true,
    addDefaultPage: false,
  });

  const compressedBlob = new Blob([new Uint8Array(compressedBytes)], { type: 'application/pdf' });
  const compressedSize = compressedBytes.length;

  console.log(`PDF basic compression: ${(originalSize / 1024).toFixed(1)}KB -> ${(compressedSize / 1024).toFixed(1)}KB (${((1 - compressedSize / originalSize) * 100).toFixed(1)}% reduction)`);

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
