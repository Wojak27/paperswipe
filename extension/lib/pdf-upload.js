// PDF compression and upload utility for the extension
// Uses pdf-lib for compression with image recompression (similar to smallpdf.com)

const MAX_FILE_SIZE = 4 * 1024 * 1024; // 4MB (Vercel serverless limit)
const MAX_ORIGINAL_SIZE = 50 * 1024 * 1024; // 50MB max original file for compression
const JPEG_QUALITY = 0.65; // JPEG quality for recompressed images
const MAX_IMAGE_DIMENSION = 1500; // Max width/height for images (pixels)
const MIN_IMAGE_SIZE_TO_COMPRESS = 50 * 1024; // Only compress images > 50KB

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
 * Recompress a JPEG image via Canvas API
 * Downscales if too large and applies JPEG compression
 */
async function recompressJpegImage(streamData) {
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
 * Compress a PDF blob with image recompression
 * Recompresses embedded JPEG images for significant size reduction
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
    const { PDFDocument, PDFName, PDFDict, PDFRawStream } = pdfLib;

    // Load document
    const pdfDoc = await PDFDocument.load(arrayBuffer, {
      ignoreEncryption: true,
      updateMetadata: false,
    });

    // Find all JPEG image XObjects
    const jpegImages = [];

    pdfDoc.context.enumerateIndirectObjects().forEach(([, obj]) => {
      if (obj instanceof PDFRawStream) {
        const subtype = obj.dict.get(PDFName.of('Subtype'));
        const filter = obj.dict.get(PDFName.of('Filter'));

        if (subtype?.toString() === '/Image' && filter?.toString().includes('DCTDecode')) {
          const streamData = obj.contents;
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
          const newImageRef = newImage.ref;

          if (newImageRef) {
            const newImageObj = pdfDoc.context.lookup(newImageRef);

            if (newImageObj instanceof PDFRawStream) {
              // Replace the original stream contents with compressed data
              obj.contents = newImageObj.contents;

              // Copy dict entries from new image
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

    // Save with maximum compression options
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
