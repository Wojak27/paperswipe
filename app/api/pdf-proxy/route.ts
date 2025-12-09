import { NextRequest, NextResponse } from 'next/server';
import { readFile } from 'fs/promises';
import { join } from 'path';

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

// Fetch PDF with exponential backoff retry logic
// Supports full PDF URLs (OpenAlex, bioRxiv, medRxiv, etc.) as well as arXiv IDs
async function fetchPDFWithRetry(
  paperId: string,
  fullPdfUrl?: string,
  attempt: number = 1
): Promise<ArrayBuffer> {
  const maxAttempts = 3;

  // Use provided full URL if available, otherwise construct arXiv URL
  let pdfUrl = fullPdfUrl || `https://export.arxiv.org/pdf/${paperId}.pdf`;
  // Convert bioRxiv/medRxiv URLs to proper PDF format
  pdfUrl = convertToPdfUrl(pdfUrl);

  try {
    console.log(`[pdf-proxy] Fetching PDF (attempt ${attempt}/${maxAttempts}):`, pdfUrl);

    const response = await fetch(pdfUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'application/pdf,*/*',
        'Accept-Language': 'en-US,en;q=0.9',
        'Cache-Control': 'no-cache',
      },
    });

    const contentType = response.headers.get('content-type') || '';
    const source = pdfUrl.includes('biorxiv.org') ? 'bioRxiv'
                 : pdfUrl.includes('medrxiv.org') ? 'medRxiv'
                 : 'arXiv';

    // Check if service returned HTML (reCAPTCHA page) instead of PDF
    if (contentType.includes('text/html') || !response.ok) {
      const statusCode = contentType.includes('text/html') ? 429 : response.status;
      console.error(`[pdf-proxy] Request failed (attempt ${attempt}/${maxAttempts}) from ${source}:`, statusCode, contentType.includes('text/html') ? 'reCAPTCHA/rate limiting detected' : response.statusText);

      // If we have attempts left and it's a rate limit error, retry with exponential backoff
      if (attempt < maxAttempts && (statusCode === 429 || contentType.includes('text/html'))) {
        const backoffDelay = Math.pow(2, attempt) * 1000; // 2s, 4s, 8s
        console.log(`[pdf-proxy] Retrying in ${backoffDelay}ms...`);
        await new Promise(resolve => setTimeout(resolve, backoffDelay));
        return fetchPDFWithRetry(paperId, fullPdfUrl, attempt + 1);
      }

      // Record failed request
      failedRequests.set(paperId, {
        timestamp: Date.now(),
        attempts: attempt,
        nextRetryTime: Date.now() + (60 * 1000), // Wait 1 minute before allowing retry
      });

      throw new Error(contentType.includes('text/html')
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

    // Retry on network errors
    if (attempt < maxAttempts) {
      const backoffDelay = Math.pow(2, attempt) * 1000;
      console.log(`[pdf-proxy] Retrying in ${backoffDelay}ms...`);
      await new Promise(resolve => setTimeout(resolve, backoffDelay));
      return fetchPDFWithRetry(paperId, fullPdfUrl, attempt + 1);
    }

    throw error;
  }
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const paperId = searchParams.get('paperId');
  const pdfUrl = searchParams.get('pdfUrl');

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
          const result = await fetchPDFWithRetry(paperId, pdfUrl || undefined);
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
