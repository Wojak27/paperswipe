import { NextRequest, NextResponse } from 'next/server';
import { readFile } from 'fs/promises';
import { join } from 'path';
import { enrichPdfUrl as enrichPdfUrlFromUnpaywall } from '@/lib/unpaywall';

// Map demo paper IDs to local PDF files
const DEMO_PDFS: Record<string, string> = {
  'demo-how-to-read': 'HowtoReadPaper.pdf',
  'demo-attention': 'NIPS-2017-attention-is-all-you-need-Paper.pdf',
  'demo-unet': '1505.04597v1.pdf',
};

// Rate limiting configuration
const MIN_REQUEST_DELAY = 1500; // 1.5 seconds between requests to arXiv
let lastRequestTime = 0;
const requestQueue: Array<() => Promise<void>> = [];
let isProcessingQueue = false;

// In-flight requests map to prevent duplicate fetches
const inflightRequests = new Map<string, Promise<ArrayBuffer>>();

// Failed requests cache with exponential backoff
interface FailedRequest {
  timestamp: number;
  attempts: number;
  nextRetryTime: number;
}
const failedRequests = new Map<string, FailedRequest>();

// Process the request queue with rate limiting
async function processQueue() {
  if (isProcessingQueue || requestQueue.length === 0) {
    return;
  }

  isProcessingQueue = true;

  while (requestQueue.length > 0) {
    const now = Date.now();
    const timeSinceLastRequest = now - lastRequestTime;

    // Wait if we need to respect rate limit
    if (timeSinceLastRequest < MIN_REQUEST_DELAY) {
      const delay = MIN_REQUEST_DELAY - timeSinceLastRequest;
      await new Promise(resolve => setTimeout(resolve, delay));
    }

    const task = requestQueue.shift();
    if (task) {
      lastRequestTime = Date.now();
      await task();
    }
  }

  isProcessingQueue = false;
}

// Convert bioRxiv/medRxiv HTML URLs to PDF URLs
function convertToPdfUrl(url: string): string {
  // Handle bioRxiv/medRxiv - convert HTML page URL to PDF URL
  if (url.includes('biorxiv.org') || url.includes('medrxiv.org')) {
    // If it already ends with .pdf, return as-is
    if (url.endsWith('.pdf')) {
      return url;
    }
    // Otherwise append .full.pdf to get the PDF version
    // Example: https://www.biorxiv.org/content/10.1101/2024.06.07.597893v2 -> https://www.biorxiv.org/content/10.1101/2024.06.07.597893v2.full.pdf
    return `${url}.full.pdf`;
  }
  // For other sources, return as-is
  return url;
}

// Helper to extract PDF URL from HTML
async function extractPdfUrlFromHtml(html: string, baseUrl: string): Promise<string | null> {
  // Look for: <meta name="citation_pdf_url" content="...">
  const citationMatch = html.match(/<meta\s+name=["']citation_pdf_url["']\s+content=["']([^"']+)["']/i);
  if (citationMatch && citationMatch[1]) {
    return citationMatch[1];
  }

  // Look for: <meta property="og:url" content="..."> if it looks like a PDF
  const ogMatch = html.match(/<meta\s+property=["']og:url["']\s+content=["']([^"']+)["']/i);
  if (ogMatch && ogMatch[1] && ogMatch[1].toLowerCase().endsWith('.pdf')) {
    return ogMatch[1];
  }

  // IEEE: Look for stamp/stamp.jsp?tp=&arnumber=...
  const stampMatch = html.match(/stamp\/stamp\.jsp\?tp=&arnumber=(\d+)/);
  if (stampMatch) {
    try {
      // Construct absolute URL from relative path
      // IEEE links are usually relative to the domain root, not the current path
      // e.g. /stamp/stamp.jsp...
      const base = new URL(baseUrl);
      const stampUrl = `${base.origin}/stamp/stamp.jsp?tp=&arnumber=${stampMatch[1]}`;
      // Only return if it's different from the current URL to avoid loops
      if (stampUrl !== baseUrl) {
        console.log(`[pdf-proxy] Found IEEE stamp link: ${stampUrl}`);
        return stampUrl;
      }
    } catch (e) {
      console.error('[pdf-proxy] Error parsing IEEE stamp URL:', e);
    }
  }

  // Generic iframe frame extraction (common for IEEE stamp pages and others)
  const iframeMatch = html.match(/<iframe\s+src=["']([^"']+)["']/i);
  if (iframeMatch && iframeMatch[1] && iframeMatch[1].toLowerCase().endsWith('.pdf')) {
    return iframeMatch[1];
  }

  // IEEE specific iframe in stamp.jsp (sometimes doesn't end in .pdf but is the PDF content)
  if (baseUrl.includes('ieeexplore.ieee.org/stamp/stamp.jsp') && iframeMatch && iframeMatch[1]) {
    return iframeMatch[1];
  }

  return null;
}

// Fetch PDF with exponential backoff retry logic
// Supports full PDF URLs (OpenAlex, bioRxiv, medRxiv, etc.) as well as arXiv IDs
async function fetchPDFWithRetry(
  paperId: string,
  fullPdfUrl?: string,
  doi?: string,
  attempt: number = 1,
  redirectCount: number = 0
): Promise<ArrayBuffer> {
  const maxAttempts = 3;
  const maxRedirects = 3; // Increased to 3 to handle DOI -> Landing -> Stamp -> PDF

  // Use provided full URL if available, otherwise construct arXiv URL
  let pdfUrl = fullPdfUrl || `https://arxiv.org/pdf/${paperId}.pdf`;
  // Convert bioRxiv/medRxiv URLs to proper PDF format
  pdfUrl = convertToPdfUrl(pdfUrl);

  try {
    console.log(`[pdf-proxy] Fetching PDF (attempt ${attempt}/${maxAttempts}, redirect ${redirectCount}):`, pdfUrl);

    const response = await fetch(pdfUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'application/pdf,text/html,*/*', // Accept HTML to check for meta tags
        'Accept-Language': 'en-US,en;q=0.9',
        'Cache-Control': 'no-cache',
      },
      redirect: 'follow', // Follow HTTP redirects
    });

    const contentType = response.headers.get('content-type') || '';

    // Determine source
    let source = 'Other';
    if (pdfUrl.includes('arxiv.org')) source = 'arXiv';
    else if (pdfUrl.includes('biorxiv.org')) source = 'bioRxiv';
    else if (pdfUrl.includes('medrxiv.org')) source = 'medRxiv';
    else if (pdfUrl.includes('ieeexplore.ieee.org')) source = 'IEEE';
    else if (pdfUrl.includes('openalex.org')) source = 'OpenAlex';

    // Handle HTML response - might be a landing page with a meta tag
    if (contentType.includes('text/html') && response.ok) {
      if (redirectCount < maxRedirects) {
        console.log(`[pdf-proxy] HTML response detected from ${source}, looking for deep link...`);
        const html = await response.text();
        const finalUrl = response.url; // Capture the final URL after redirects
        const deepLink = await extractPdfUrlFromHtml(html, finalUrl);

        if (deepLink) {
          console.log(`[pdf-proxy] Found PDF deep link: ${deepLink}`);
          // Reset attempts for the new URL, but increment redirect count
          return fetchPDFWithRetry(paperId, deepLink, doi, 1, redirectCount + 1);
        } else {
          console.log(`[pdf-proxy] No PDF deep link found in HTML from ${source}`);
          // If it's IEEE and we failed to find a link in the stamp page, it might require JS.
          // We can't do much more here without a headless browser.
        }
      } else {
        console.log(`[pdf-proxy] Max redirects reached, aborting HTML fallback`);
      }
    }

    // Check if service returned HTML (reCAPTCHA page) instead of PDF (if it wasn't handled above or failed fallback)
    if (contentType.includes('text/html') || !response.ok) {
      const statusCode = contentType.includes('text/html') ? 429 : response.status;

      // Only treat HTML as rate-limit for arXiv
      let isRateLimit = statusCode === 429;
      if (source === 'arXiv' && contentType.includes('text/html')) {
        isRateLimit = true;
      }

      console.error(`[pdf-proxy] Request failed (attempt ${attempt}/${maxAttempts}) from ${source}:`, statusCode, isRateLimit ? 'reCAPTCHA/rate limiting detected' : response.statusText);

      // If it's a rate limit error, skip retries and try Unpaywall immediately
      // No point retrying when we're rate limited - go straight to fallback
      if (isRateLimit && doi) {
        console.log(`[pdf-proxy] Rate limit detected, skipping retries and trying Unpaywall immediately for DOI: ${doi}`);
        try {
          const unpaywallPdfUrl = await enrichPdfUrlFromUnpaywall(doi);
          if (unpaywallPdfUrl && unpaywallPdfUrl !== fullPdfUrl) {
            console.log(`[pdf-proxy] Unpaywall found alternative PDF: ${unpaywallPdfUrl}`);
            // Try fetching from Unpaywall URL (start fresh with attempt 1)
            return fetchPDFWithRetry(paperId, unpaywallPdfUrl, doi, 1, 0);
          } else {
            console.log(`[pdf-proxy] Unpaywall did not find an alternative PDF`);
          }
        } catch (unpaywallError) {
          console.error('[pdf-proxy] Unpaywall fallback failed:', unpaywallError);
        }
        // After trying Unpaywall for rate limit, fail immediately - no point retrying
        console.log(`[pdf-proxy] Rate limit + no Unpaywall alternative, failing immediately`);
        failedRequests.set(paperId, {
          timestamp: Date.now(),
          attempts: maxAttempts, // Mark as exhausted
          nextRetryTime: Date.now() + (60 * 1000),
        });
        throw new Error(`${source} is temporarily unavailable (rate limiting) and no Unpaywall alternative found.`);
      }

      // For non-rate-limit errors, retry with exponential backoff if we have attempts left
      if (attempt < maxAttempts && !isRateLimit) {
        const backoffDelay = Math.pow(2, attempt) * 1000; // 2s, 4s, 8s
        console.log(`[pdf-proxy] Retrying in ${backoffDelay}ms...`);
        await new Promise(resolve => setTimeout(resolve, backoffDelay));
        return fetchPDFWithRetry(paperId, fullPdfUrl, doi, attempt + 1, redirectCount);
      }

      // Try Unpaywall as last resort for non-rate-limit errors
      if (doi && attempt === maxAttempts && !isRateLimit) {
        console.log(`[pdf-proxy] All attempts failed, trying Unpaywall as fallback for DOI: ${doi}`);
        try {
          const unpaywallPdfUrl = await enrichPdfUrlFromUnpaywall(doi);
          if (unpaywallPdfUrl && unpaywallPdfUrl !== fullPdfUrl) {
            console.log(`[pdf-proxy] Unpaywall found alternative PDF: ${unpaywallPdfUrl}`);
            // Try fetching from Unpaywall URL (start fresh with attempt 1)
            return fetchPDFWithRetry(paperId, unpaywallPdfUrl, doi, 1, 0);
          }
        } catch (unpaywallError) {
          console.error('[pdf-proxy] Unpaywall fallback failed:', unpaywallError);
        }
      }

      // Record failed request
      failedRequests.set(paperId, {
        timestamp: Date.now(),
        attempts: attempt,
        nextRetryTime: Date.now() + (60 * 1000), // Wait 1 minute before allowing retry
      });

      throw new Error(isRateLimit
        ? `${source} is temporarily unavailable (rate limiting). Please try again in a moment.`
        : `Failed to fetch PDF from ${source}`);
    }

    // Get the PDF as a buffer
    const pdfBuffer = await response.arrayBuffer();
    console.log('[pdf-proxy] PDF fetched successfully, size:', pdfBuffer.byteLength);

    // Clear any failed request record on success
    failedRequests.delete(paperId);

    return pdfBuffer;
  } catch (error) {
    console.error(`[pdf-proxy] Error fetching PDF (attempt ${attempt}/${maxAttempts}):`, error);

    // Try Unpaywall as last resort before failing
    if (doi && attempt === maxAttempts && !fullPdfUrl?.includes('unpaywall.org')) {
      console.log(`[pdf-proxy] All attempts failed, trying Unpaywall as final fallback for DOI: ${doi}`);
      try {
        const unpaywallPdfUrl = await enrichPdfUrlFromUnpaywall(doi);
        if (unpaywallPdfUrl && unpaywallPdfUrl !== fullPdfUrl) {
          console.log(`[pdf-proxy] Unpaywall found alternative PDF: ${unpaywallPdfUrl}`);
          // Try fetching from Unpaywall URL (start fresh with attempt 1)
          return fetchPDFWithRetry(paperId, unpaywallPdfUrl, doi, 1, 0);
        }
      } catch (unpaywallError) {
        console.error('[pdf-proxy] Unpaywall fallback failed:', unpaywallError);
      }
    }

    // Retry on network errors
    if (attempt < maxAttempts) {
      const backoffDelay = Math.pow(2, attempt) * 1000;
      console.log(`[pdf-proxy] Retrying in ${backoffDelay}ms...`);
      await new Promise(resolve => setTimeout(resolve, backoffDelay));
      return fetchPDFWithRetry(paperId, fullPdfUrl, doi, attempt + 1, redirectCount);
    }

    throw error;
  }
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const paperId = searchParams.get('paperId');
  const pdfUrl = searchParams.get('pdfUrl');
  const doi = searchParams.get('doi');

  if (!paperId) {
    return NextResponse.json(
      { error: 'Missing paperId parameter' },
      { status: 400 }
    );
  }

  try {
    // Check if this is a demo paper - serve from local files (no rate limiting needed)
    if (paperId in DEMO_PDFS) {
      const filename = DEMO_PDFS[paperId];
      const filePath = join(process.cwd(), 'public', filename);

      console.log('[pdf-proxy] Serving local demo PDF:', filename);
      const pdfBuffer = await readFile(filePath);

      return new NextResponse(pdfBuffer, {
        headers: {
          'Content-Type': 'application/pdf',
          'Cache-Control': 'public, max-age=31536000, immutable',
          'Access-Control-Allow-Origin': '*',
        },
      });
    }

    // Check if this request recently failed and should be blocked temporarily
    const failedRequest = failedRequests.get(paperId);
    if (failedRequest && Date.now() < failedRequest.nextRetryTime) {
      const waitTime = Math.ceil((failedRequest.nextRetryTime - Date.now()) / 1000);
      console.log(`[pdf-proxy] Request blocked, retry in ${waitTime}s`);
      return NextResponse.json(
        {
          error: 'Request recently failed. Please wait before retrying.',
          retryAfter: waitTime
        },
        { status: 429 }
      );
    }

    // Check if there's already an in-flight request for this paper
    const existingRequest = inflightRequests.get(paperId);
    if (existingRequest) {
      console.log('[pdf-proxy] Waiting for existing in-flight request for:', paperId);
      try {
        const pdfBuffer = await existingRequest;
        return new NextResponse(pdfBuffer, {
          headers: {
            'Content-Type': 'application/pdf',
            'Cache-Control': 'public, max-age=86400', // Cache for 24 hours
            'Access-Control-Allow-Origin': '*',
          },
        });
      } catch (error) {
        return NextResponse.json(
          { error: error instanceof Error ? error.message : 'Failed to proxy PDF' },
          { status: 500 }
        );
      }
    }

    // Create a new request promise
    const requestPromise = new Promise<ArrayBuffer>((resolve, reject) => {
      // Add to queue with rate limiting
      requestQueue.push(async () => {
        try {
          const result = await fetchPDFWithRetry(paperId, pdfUrl || undefined, doi || undefined);
          resolve(result);
        } catch (error) {
          console.error('[pdf-proxy] Error in queue processing:', error);
          reject(error);
        } finally {
          // Remove from in-flight requests
          inflightRequests.delete(paperId);
        }
      });

      // Start processing the queue
      processQueue();
    });

    // Store in-flight request
    inflightRequests.set(paperId, requestPromise);

    try {
      const pdfBuffer = await requestPromise;
      return new NextResponse(pdfBuffer, {
        headers: {
          'Content-Type': 'application/pdf',
          'Cache-Control': 'public, max-age=86400', // Cache for 24 hours
          'Access-Control-Allow-Origin': '*',
        },
      });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : 'Failed to proxy PDF' },
        { status: 500 }
      );
    }
  } catch (error) {
    console.error('[pdf-proxy] Error in GET handler:', error);
    inflightRequests.delete(paperId);
    return NextResponse.json(
      { error: 'Failed to proxy PDF' },
      { status: 500 }
    );
  }
}
