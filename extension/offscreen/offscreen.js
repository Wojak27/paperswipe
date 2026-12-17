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

    // Skip very large PDFs to avoid memory issues
    const contentLength = response.headers.get('content-length');
    if (contentLength && parseInt(contentLength) > 50 * 1024 * 1024) {
      console.warn('[Paperswipe] PDF too large for extraction:', contentLength);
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

    // Last resort: extract title from PDF text using font-size heuristics
    const titleResult = await extractTitleFromPdf(pdf, url);
    if (titleResult) {
      return titleResult;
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

  // Fallback: use PDF's Title metadata field if it looks like a real paper title
  const pdfTitle = info.Title;
  if (pdfTitle && pdfTitle.length > 10 && pdfTitle.length < 300) {
    if (!pdfTitle.match(/\.pdf$/i) &&
        !pdfTitle.match(/^untitled$/i) &&
        !pdfTitle.match(/^Microsoft Word/i) &&
        !pdfTitle.match(/^\d+$/) &&
        !pdfTitle.match(/^slide/i)) {
      return { type: 'title_search', id: pdfTitle, source: 'pdf_metadata', url, metadata: { title: pdfTitle } };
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
 * Extract title (and optionally authors) from a PDF's first page using font-size heuristics.
 * This is the last-resort fallback when no DOI or arXiv ID is found.
 */
async function extractTitleFromPdf(pdf, url) {
  try {
    const page = await pdf.getPage(1);
    const textContent = await page.getTextContent();

    const items = textContent.items.filter(item => item.str && item.str.trim().length > 0);
    if (items.length === 0) return null;

    // Group items into lines by Y coordinate
    const lines = [];
    let currentLine = { items: [], y: null, maxFontSize: 0, text: '' };

    for (const item of items) {
      const y = Math.round(item.transform[5]);
      const fontSize = Math.abs(item.transform[3]);

      if (currentLine.y === null || Math.abs(y - currentLine.y) < 3) {
        currentLine.items.push(item);
        if (currentLine.y === null) currentLine.y = y;
        currentLine.maxFontSize = Math.max(currentLine.maxFontSize, fontSize);
      } else {
        currentLine.text = currentLine.items.map(i => i.str).join(' ').trim();
        if (currentLine.text) lines.push({ ...currentLine });
        currentLine = { items: [item], y, maxFontSize: fontSize, text: '' };
      }
    }
    // Last line
    currentLine.text = currentLine.items.map(i => i.str).join(' ').trim();
    if (currentLine.text) lines.push({ ...currentLine });

    // Filter significant lines (>5 chars)
    const significantLines = lines.filter(l => l.text.length > 5);
    if (significantLines.length === 0) return null;

    // Find body font size (most common) and max font size
    const bodyFontSize = findBodyFontSize(lines);
    const maxFontSize = Math.max(...significantLines.map(l => l.maxFontSize));

    // Title must be noticeably larger than body text
    if (maxFontSize <= bodyFontSize * 1.2) return null;

    // Collect title lines: contiguous lines at the largest font size
    const titleLines = [];
    let foundTitle = false;
    for (const line of significantLines) {
      if (line.maxFontSize >= maxFontSize * 0.9) {
        if (isHeaderLine(line.text)) continue;
        titleLines.push(line.text);
        foundTitle = true;
      } else if (foundTitle) {
        break;
      }
    }

    const title = titleLines.join(' ').trim();
    if (!title || title.length < 10 || title.length > 300) return null;

    // Extract authors from lines immediately after the title
    const authors = extractAuthorsFromLines(lines, titleLines, bodyFontSize, maxFontSize);

    return {
      type: 'title_search',
      id: title,
      source: 'pdf_text',
      url,
      metadata: { title, authors },
    };
  } catch (error) {
    console.warn('Title extraction from PDF failed:', error);
    return null;
  }
}

/**
 * Find the most common font size (body text) across all lines
 */
function findBodyFontSize(lines) {
  const fontSizeCounts = {};
  for (const line of lines) {
    // Round to nearest 0.5 to group similar sizes
    const rounded = Math.round(line.maxFontSize * 2) / 2;
    fontSizeCounts[rounded] = (fontSizeCounts[rounded] || 0) + 1;
  }
  let maxCount = 0;
  let bodySize = 10;
  for (const [size, count] of Object.entries(fontSizeCounts)) {
    if (count > maxCount) {
      maxCount = count;
      bodySize = parseFloat(size);
    }
  }
  return bodySize;
}

/**
 * Check if a line looks like a header/footer rather than a paper title
 */
function isHeaderLine(text) {
  const headerPatterns = [
    /^proceedings\s+of/i,
    /^conference\s+on/i,
    /^workshop\s+on/i,
    /^journal\s+of/i,
    /^transactions\s+on/i,
    /^accepted\s+(at|to|by|for)/i,
    /^published\s+(in|at|by)/i,
    /^preprint/i,
    /^under\s+review/i,
    /^draft/i,
    /^\d{1,2}\s+(january|february|march|april|may|june|july|august|september|october|november|december)/i,
    /^(january|february|march|april|may|june|july|august|september|october|november|december)\s+\d/i,
    /^\d+\s*$/,  // page numbers
    /^vol\.\s*\d/i,
    /^ieee\b/i,
    /^acm\b/i,
    /^springer\b/i,
    /^elsevier\b/i,
  ];
  return headerPatterns.some(p => p.test(text.trim()));
}

/**
 * Extract author names from lines between the title and abstract/body text
 */
function extractAuthorsFromLines(allLines, titleLines, bodyFontSize, maxFontSize) {
  if (titleLines.length === 0) return null;

  // Find the index of the last title line
  const lastTitleText = titleLines[titleLines.length - 1];
  let lastTitleIdx = -1;
  for (let i = 0; i < allLines.length; i++) {
    if (allLines[i].text === lastTitleText) {
      lastTitleIdx = i;
    }
  }
  if (lastTitleIdx < 0) return null;

  // Look at lines after the title, before the abstract/body
  const candidateLines = [];
  for (let i = lastTitleIdx + 1; i < allLines.length && i < lastTitleIdx + 8; i++) {
    const line = allLines[i];
    // Stop at abstract or body text
    if (line.text.match(/^abstract/i)) break;
    // Stop at lines that are clearly body text (small font, long text)
    if (line.maxFontSize <= bodyFontSize && line.text.length > 100) break;
    // Author lines are typically between title and body font size
    if (line.maxFontSize < maxFontSize * 0.9 && line.text.length > 3) {
      candidateLines.push(line.text);
    }
  }

  if (candidateLines.length === 0) return null;

  // Try to parse author names from candidate lines
  const authorText = candidateLines.join(', ');
  // Split by common delimiters
  const authors = authorText
    .split(/[,;]\s*|\s+and\s+/i)
    .map(a => a.replace(/\d+/g, '').replace(/[*†‡§∥⊥#]/g, '').trim())
    .filter(a => {
      // Filter out non-name strings
      if (a.length < 2 || a.length > 50) return false;
      if (a.match(/university|institute|department|school|lab|center|college/i)) return false;
      if (a.match(/@/)) return false;  // email addresses
      if (a.match(/^\d/)) return false;
      // Must contain at least one letter
      return /[a-zA-Z]/.test(a);
    });

  return authors.length > 0 ? authors : null;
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
