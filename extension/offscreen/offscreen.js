// Offscreen document for PDF processing
// This runs in a DOM context where we can use pdf.js and pdf-lib

let pdfjsLib = null;
let PDFLib = null;

/**
 * Load pdf.js library
 */
async function loadPdfJs() {
  if (pdfjsLib) return pdfjsLib;

  try {
    pdfjsLib = await import(chrome.runtime.getURL('lib/pdfjs/pdf.min.mjs'));
    pdfjsLib.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL('lib/pdfjs/pdf.worker.min.mjs');
    return pdfjsLib;
  } catch (error) {
    console.error('Failed to load pdf.js:', error);
    return null;
  }
}

/**
 * Load pdf-lib library
 */
async function loadPdfLib() {
  if (PDFLib) return PDFLib;

  try {
    PDFLib = await import(chrome.runtime.getURL('lib/pdf-lib.esm.min.js'));
    return PDFLib;
  } catch (error) {
    console.error('Failed to load pdf-lib:', error);
    return null;
  }
}

/**
 * Extract paper identifier from a PDF URL
 */
async function extractPdfMetadata(url) {
  try {
    const pdfjs = await loadPdfJs();
    if (!pdfjs) {
      console.error('pdf.js not available');
      return null;
    }

    // Fetch PDF with proper headers
    const response = await fetch(url, {
      headers: {
        'Accept': 'application/pdf',
      },
    });

    if (!response.ok) {
      console.error('Failed to fetch PDF:', response.status);
      return null;
    }

    const arrayBuffer = await response.arrayBuffer();
    const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;

    // Try to get DOI from PDF metadata first
    const metadata = await pdf.getMetadata();
    const metadataResult = extractFromMetadata(metadata, url);
    if (metadataResult) {
      return metadataResult;
    }

    // Search first 3 pages for DOI patterns
    const maxPages = Math.min(pdf.numPages, 3);
    for (let i = 1; i <= maxPages; i++) {
      const page = await pdf.getPage(i);
      const textContent = await page.getTextContent();
      const text = textContent.items.map(item => item.str).join(' ');

      const textResult = extractFromText(text, url);
      if (textResult) {
        return textResult;
      }
    }

    return null;
  } catch (error) {
    console.error('PDF parsing error:', error);
    return null;
  }
}

/**
 * Extract identifier from PDF metadata
 */
function extractFromMetadata(metadata, url) {
  const info = metadata?.info || {};
  const metadataXml = metadata?.metadata;

  // Check common metadata fields for DOI
  const fieldsToCheck = [
    info.Subject,
    info.Keywords,
    info.Title,
    info.Custom?.doi,
    info.Custom?.DOI,
  ].filter(Boolean);

  for (const field of fieldsToCheck) {
    const doi = extractDoi(field);
    if (doi) {
      return { type: 'doi', id: doi, source: 'pdf_metadata', url };
    }

    const arxiv = extractArxiv(field);
    if (arxiv) {
      return { type: 'arxiv', id: arxiv, source: 'pdf_metadata', url };
    }
  }

  // Check XMP metadata if available
  if (metadataXml) {
    try {
      const xmlString = typeof metadataXml.getRaw === 'function'
        ? metadataXml.getRaw()
        : String(metadataXml);

      // Look for DOI in XMP
      const doiMatch = xmlString.match(/doi[>:]\s*(10\.\d{4,}\/[^\s<"]+)/i);
      if (doiMatch) {
        return { type: 'doi', id: cleanDoi(doiMatch[1]), source: 'pdf_xmp', url };
      }

      // Look for arXiv in XMP
      const arxivMatch = xmlString.match(/arxiv[>:]\s*(\d{4}\.\d{4,5})/i);
      if (arxivMatch) {
        return { type: 'arxiv', id: arxivMatch[1], source: 'pdf_xmp', url };
      }
    } catch (e) {
      // XMP parsing failed, continue
    }
  }

  return null;
}

/**
 * Extract identifier from page text
 */
function extractFromText(text, url) {
  // Clean text
  const cleanText = text.replace(/\s+/g, ' ');

  // Look for DOI patterns
  const doi = extractDoi(cleanText);
  if (doi) {
    return { type: 'doi', id: doi, source: 'pdf_text', url };
  }

  // Look for arXiv patterns
  const arxiv = extractArxiv(cleanText);
  if (arxiv) {
    return { type: 'arxiv', id: arxiv, source: 'pdf_text', url };
  }

  return null;
}

/**
 * Extract DOI from text
 */
function extractDoi(text) {
  if (!text) return null;

  // DOI patterns - be careful not to match too greedily
  const patterns = [
    /\bdoi[:\s]+?(10\.\d{4,}\/[^\s,;]+)/i,
    /\bhttps?:\/\/doi\.org\/(10\.\d{4,}\/[^\s,;]+)/i,
    /\b(10\.\d{4,}\/[^\s,;"'<>]+)/,
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) {
      return cleanDoi(match[1]);
    }
  }

  return null;
}

/**
 * Extract arXiv ID from text
 */
function extractArxiv(text) {
  if (!text) return null;

  const patterns = [
    /\barxiv[:\s]+?(\d{4}\.\d{4,5})/i,
    /\barxiv\.org\/abs\/(\d{4}\.\d{4,5})/i,
    /\barxiv\.org\/pdf\/(\d{4}\.\d{4,5})/i,
    // Old arXiv format
    /\barxiv[:\s]+?([a-z-]+\/\d{7})/i,
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) {
      return match[1].replace(/v\d+$/, ''); // Remove version
    }
  }

  return null;
}

/**
 * Clean DOI string
 */
function cleanDoi(doi) {
  if (!doi) return null;

  // Remove trailing punctuation and common URL artifacts
  return doi
    .replace(/[.,;:\s]+$/, '')
    .replace(/[)\]}>]+$/, '')
    .replace(/^["'<\[({]+/, '');
}

/**
 * Process PDF: fetch, optionally compress, and return base64
 */
async function processPdf(url) {
  try {
    // Fetch the PDF
    const response = await fetch(url, {
      headers: {
        'Accept': 'application/pdf',
      },
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch PDF: ${response.status}`);
    }

    const originalBuffer = await response.arrayBuffer();
    const originalSize = originalBuffer.byteLength;

    // Try to compress with pdf-lib
    let finalBuffer = originalBuffer;
    let compressionRatio = 1;

    try {
      const pdfLib = await loadPdfLib();
      if (pdfLib) {
        // Load and re-save the PDF (this can reduce size)
        const pdfDoc = await pdfLib.PDFDocument.load(originalBuffer, {
          ignoreEncryption: true,
        });

        const compressedBytes = await pdfDoc.save({
          useObjectStreams: true,
          addDefaultPage: false,
        });

        // Only use compressed version if it's actually smaller
        if (compressedBytes.byteLength < originalSize) {
          finalBuffer = compressedBytes.buffer;
          compressionRatio = compressedBytes.byteLength / originalSize;
        }
      }
    } catch (compressError) {
      console.warn('PDF compression failed, using original:', compressError);
    }

    // Calculate hash
    const hashBuffer = await crypto.subtle.digest('SHA-256', finalBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hash = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');

    // Convert to base64
    const bytes = new Uint8Array(finalBuffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    const base64 = btoa(binary);

    return {
      base64,
      hash,
      originalSize,
      finalSize: finalBuffer.byteLength,
      compressionRatio,
    };
  } catch (error) {
    console.error('PDF processing error:', error);
    return { error: error.message };
  }
}

// Listen for messages from the service worker
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  // Only handle messages meant for us
  if (request.target !== 'offscreen') {
    return false;
  }

  handleMessage(request).then(sendResponse).catch((error) => {
    sendResponse({ error: error.message });
  });

  return true; // Keep channel open for async response
});

async function handleMessage(request) {
  switch (request.action) {
    case 'extractPdfMetadata':
      const paperInfo = await extractPdfMetadata(request.url);
      return { paperInfo };

    case 'processPdf':
      return processPdf(request.url);

    default:
      throw new Error(`Unknown action: ${request.action}`);
  }
}
