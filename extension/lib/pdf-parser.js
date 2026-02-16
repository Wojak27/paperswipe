// PDF metadata extraction utility
// Uses pdf.js to extract DOI and other identifiers from PDFs

let pdfjsLib = null;

/**
 * Lazily load pdf.js library
 */
async function loadPdfJs() {
  if (pdfjsLib) return pdfjsLib;

  try {
    pdfjsLib = await import('./pdfjs/pdf.min.mjs');
    pdfjsLib.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL('lib/pdfjs/pdf.worker.min.mjs');
    return pdfjsLib;
  } catch (error) {
    console.error('Failed to load pdf.js:', error);
    return null;
  }
}

/**
 * Extract paper identifier from a PDF URL
 * @param {string} url - URL of the PDF
 * @returns {Promise<Object|null>} Paper info with type and id, or null
 */
export async function extractPdfMetadata(url) {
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
 * Check if URL is likely a PDF
 */
export function isPdfUrl(url) {
  if (!url) return false;

  const lowerUrl = url.toLowerCase();

  // Direct PDF file
  if (lowerUrl.endsWith('.pdf')) return true;

  // Common PDF URL patterns
  if (lowerUrl.includes('/pdf/')) return true;
  if (lowerUrl.includes('.pdf?')) return true;
  if (lowerUrl.includes('/pdfs/')) return true;

  // arXiv PDF URLs
  if (lowerUrl.includes('arxiv.org/pdf/')) return true;

  // bioRxiv/medRxiv PDF URLs
  if ((lowerUrl.includes('biorxiv.org') || lowerUrl.includes('medrxiv.org')) &&
      lowerUrl.includes('.full.pdf')) return true;

  return false;
}
