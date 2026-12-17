import { NextRequest, NextResponse } from 'next/server';
import { readFile, stat } from 'fs/promises';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { normalizePdfUrl } from '@/lib/url-normalizer';
import { join } from 'path';
import { createServiceClient } from '@/lib/supabase/server';
import { isPublicHttpUrl, safeFetch, UnsafeUrlError } from '@/lib/safe-fetch';
import { BufferCache } from '@/lib/pdf-proxy/buffer-cache';
import { HostLimiter } from '@/lib/pdf-proxy/host-limiter';
import { sliceForRange } from '@/lib/pdf-proxy/range';
// import { enrichPdfUrl as enrichPdfUrlFromUnpaywall } from '@/lib/unpaywall';

export const maxDuration = 60; // Set max duration to 60 seconds (max for Hobby plan)

// Map demo paper IDs to local PDF files
const DEMO_PDFS: Record<string, string> = {
  'demo-how-to-read': 'HowtoReadPaper.pdf',
  'demo-attention': 'NIPS-2017-attention-is-all-you-need-Paper.pdf',
  'demo-unet': '1505.04597v1.pdf',
};



const MB = 1024 * 1024;

// Every PDF fetched from a publisher is kept in memory for a while, so repeat
// opens, other readers and pdf.js byte-range requests are served without going
// back upstream. Tune the budget with PDF_CACHE_MAX_MB (per server instance).
const pdfCache = new BufferCache({
  maxBytes: (Number(process.env.PDF_CACHE_MAX_MB) || 200) * MB,
  maxEntryBytes: 64 * MB,
  ttlMs: 30 * 60 * 1000,
});

// Politeness towards each publisher host: a burst of 3 downloads goes out at
// once, after that one every ~3-4 s, at most 2 in parallel. Hosts never wait
// for each other.
const hostLimiter = new HostLimiter({ burst: 3, refillMs: 3000, maxConcurrent: 2, jitterMs: 1000 });

// PDFs that turned out too large to cache: do not keep re-downloading them in
// the background on every range request.
const uncacheable = new Map<string, number>(); // url -> expiry
const UNCACHEABLE_TTL = 30 * 60 * 1000;

// Publishers that answered "slow down": url -> time we may try again.
const backoffUntil = new Map<string, number>();
const DEFAULT_BACKOFF_MS = 30 * 1000;
const MAX_BACKOFF_MS = 120 * 1000;

/** Seconds until `url` may be fetched again, or 0. */
function backoffSeconds(url: string): number {
  const until = backoffUntil.get(url);
  if (!until) return 0;
  const remaining = until - Date.now();
  if (remaining <= 0) {
    backoffUntil.delete(url);
    return 0;
  }
  return Math.ceil(remaining / 1000);
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return 'unknown';
  }
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Expose-Headers': 'Content-Range, Accept-Ranges, Content-Length',
};

// Successful PDF responses are safe to keep: a day in the browser, a week on the CDN.
const PDF_CACHE_CONTROL = 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400';

/** Send a PDF that is in memory, honouring a Range header if there is one. */
function pdfResponse(buffer: ArrayBuffer, rangeHeader: string | null, cacheStatus: 'HIT' | 'MISS'): NextResponse {
  const base = {
    'Content-Type': 'application/pdf',
    'Accept-Ranges': 'bytes',
    'Cache-Control': PDF_CACHE_CONTROL,
    'X-PDF-Cache': cacheStatus,
    ...CORS_HEADERS,
  };

  const range = sliceForRange(buffer, rangeHeader);
  if (range) {
    return new NextResponse(range.body, {
      status: range.status,
      headers: {
        ...base,
        'Content-Range': range.contentRange,
        'Content-Length': String(range.body?.byteLength ?? 0),
      },
    });
  }

  return new NextResponse(buffer, {
    headers: { ...base, 'Content-Length': String(buffer.byteLength) },
  });
}

/**
 * The bytes of `pdfUrl`: from memory, from a download already in progress, or
 * from the publisher (through the per-host limiter).
 */
async function loadPdf(paperId: string, pdfUrl: string): Promise<{ buffer: ArrayBuffer; hit: boolean }> {
  const result = await pdfCache.getOrLoad(pdfUrl, () =>
    hostLimiter.run(hostOf(pdfUrl), () => fetchPDFWithRetry(paperId, pdfUrl)),
  );
  if (!result.hit && !pdfCache.has(pdfUrl)) {
    uncacheable.set(pdfUrl, Date.now() + UNCACHEABLE_TTL);
  }
  return result;
}

/** Turn a failed download into the response the client should see. */
function pdfErrorResponse(error: unknown, pdfUrl: string): NextResponse {
  const message = error instanceof Error ? error.message : 'Failed to proxy PDF';
  const status = (error as { status?: number } | null)?.status;

  // The publisher is rate limiting us (an explicit 429, or arXiv & co. serving
  // an HTML "slow down" page). Hold off this URL and tell the client how long.
  const rateLimited = status === 429 || message.includes('Rate limit') || /Received HTML content instead of PDF from /.test(message);
  if (rateLimited) {
    const upstreamWait = Number((error as { retryAfter?: number } | null)?.retryAfter) * 1000;
    const wait = Math.min(MAX_BACKOFF_MS, Math.max(DEFAULT_BACKOFF_MS, Number.isFinite(upstreamWait) ? upstreamWait : 0));
    backoffUntil.set(pdfUrl, Date.now() + wait);
    return NextResponse.json(
      { error: 'The publisher is rate limiting requests for this PDF. Try again shortly.', retryAfter: Math.ceil(wait / 1000) },
      { status: 429, headers: { 'Retry-After': String(Math.ceil(wait / 1000)), 'Cache-Control': 'no-store' } },
    );
  }

  // Known, permanent conditions the client handles by offering other sources.
  const expected =
    error instanceof UnsafeUrlError ||
    message.includes('DOI Resolver') ||
    message.includes('Known Blocked Domain') ||
    message.includes('Not a PDF');
  if (expected) {
    return NextResponse.json({ error: message }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  // Anything else is an upstream failure. It is not remembered: the next
  // request simply tries again. (Any failure used to lock the paper out with
  // 429 for a minute.)
  return NextResponse.json(
    { error: message },
    { status: status && status >= 400 ? status : 502, headers: { 'Cache-Control': 'no-store' } },
  );
}

// "Does this work have a user-uploaded PDF?" is asked on every request,
// including each of the dozens of range requests pdf.js makes per document.
// Remember the answer briefly instead of querying the database every time.
const uploadedPdfLookups = new Map<string, { path: string | null; expires: number }>();
const UPLOADED_LOOKUP_TTL = 30 * 1000;

async function getUploadedPdfPath(workId: string): Promise<string | null> {
  const cached = uploadedPdfLookups.get(workId);
  if (cached && cached.expires > Date.now()) return cached.path;

  let path: string | null = null;
  try {
    const supabase = await createServiceClient();
    const { data: workPdf } = await supabase
      .from('work_pdfs')
      .select('pdf_hash, pdf_files(storage_path)')
      .eq('work_id', workId)
      .eq('is_primary', true)
      .single();

    if (workPdf && workPdf.pdf_files) {
      const pdfFiles = workPdf.pdf_files as { storage_path?: string } | { storage_path?: string }[];
      path = (Array.isArray(pdfFiles) ? pdfFiles[0]?.storage_path : pdfFiles?.storage_path) || null;
    }
  } catch {
    // No uploaded PDF (or the lookup failed): fall through to the publisher copy.
  }

  if (uploadedPdfLookups.size > 5000) uploadedPdfLookups.clear();
  uploadedPdfLookups.set(workId, { path, expires: Date.now() + UPLOADED_LOOKUP_TTL });
  return path;
}

// Cookie Jar for session persistence (to avoid looking like a new bot every time)
const cookieJar = new Map<string, string>(); // domain -> cookie string

// User Agent Rotation
const USER_AGENTS = [
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel OS X 10.15; rv:123.0) Gecko/20100101 Firefox/123.0',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.3 Safari/605.1.15',
];

function getRandomUserAgent(): string {
  return USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
}

function getCookiesForUrl(urlStr: string): string {
  try {
    const url = new URL(urlStr);
    return cookieJar.get(url.hostname) || '';
  } catch {
    return '';
  }
}

function saveCookiesFromResponse(urlStr: string, response: Response) {
  try {
    const url = new URL(urlStr);
    const setCookie = response.headers.get('set-cookie');
    if (setCookie) {
      // Simple cookie storage - just keeping the last set-cookie header for the domain
      // A more robust implementation would parse and merge cookies, but this often suffices for simple session IDs
      cookieJar.set(url.hostname, setCookie);
    }
  } catch (e) {
    // Ignore cookie errors
  }
}

// Function to record a blocked domain
async function recordBlockedDomain(urlStr: string, statusCode: number) {
  try {
    const url = new URL(urlStr);
    const hostname = url.hostname;

    // NEVER block resolving services like doi.org OR core repositories
    if (hostname.includes('doi.org') ||
      hostname.includes('arxiv.org') ||
      hostname.includes('biorxiv.org') ||
      hostname.includes('medrxiv.org')) {
      console.warn(`[pdf-proxy] Skipping block for core service: ${hostname}`);
      return;
    }

    const supabase = await createServiceClient();

    // Upsert to update last_error_code and increment stats if we wanted to track counts
    // For now simple insert/ignore or update
    await supabase
      .from('blocked_pdf_domains')
      .upsert({
        domain: hostname,
        last_error_code: statusCode,
      }, { onConflict: 'domain' });

    console.log(`[pdf-proxy] Recorded blocked domain: ${hostname} (Status: ${statusCode})`);
  } catch (error) {
    console.error('[pdf-proxy] Failed to record blocked domain:', error);
    // We don't throw here to avoid crashing the whole request just because tracking failed
  }
}

// Helper to resolve indirect repository URLs (like pub.dzne.de)
async function resolveRepositoryPdfUrl(urlStr: string): Promise<string> {
  const url = new URL(urlStr);

  // DZNE Repository (Invenio based)
  if (url.hostname.includes('pub.dzne.de')) {
    console.log(`[pdf-proxy] Resolving repository URL: ${urlStr}`);
    try {
      const response = await safeFetch(urlStr, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; PaperSwipe/1.0; +http://localhost:3000)'
        }
      });
      const html = await response.text();

      // Look for link pattern: href=".../files/....pdf"
      // <a  href="https://pub.dzne.de/record/282573/files/DZNE-2025-01333.pdf">
      const match = html.match(/href="([^"]+\/files\/[^"]+\.pdf)"/i);

      if (match && match[1]) {
        const resolvedUrl = match[1];
        console.log(`[pdf-proxy] ✅ Resolved PDF URL: ${resolvedUrl}`);
        return resolvedUrl;
      }
    } catch (e) {
      console.warn(`[pdf-proxy] Failed to resolve repository URL ${urlStr}:`, e);
    }
  }

  return urlStr;
}

// Check if domain is known to be blocked
async function isDomainBlocked(urlStr: string): Promise<boolean> {
  try {
    const url = new URL(urlStr);
    const hostname = url.hostname;

    // Core allowlist - these are never "blocked" even if in DB
    if (hostname.includes('arxiv.org') ||
      hostname.includes('biorxiv.org') ||
      hostname.includes('medrxiv.org')) {
      return false;
    }

    const supabase = await createServiceClient();

    const { data } = await supabase
      .from('blocked_pdf_domains')
      .select('domain')
      .eq('domain', hostname)
      .single();

    return !!data;
  } catch (error) {
    return false; // Fail open if check fails (e.g. DB error)
  }
}

// Fetch PDF with exponential backoff retry logic
// Only handles the provided URL, trusting it is a direct link or handles redirects
async function fetchPDFWithRetry(
  paperId: string,
  fullPdfUrl?: string,
  attempt: number = 1
): Promise<ArrayBuffer> {
  const maxAttempts = 1;

  // STRICT CHECK: We must have a PDF URL.
  if (!fullPdfUrl) {
    throw new Error('No PDF URL provided. Proxy requires an explicit PDF URL.');
  }

  // RESOLVE REPOSITORY URLS (e.g. pub.dzne.de)
  // This happens before normalization because the resolved URL might need normalization too
  // or it might be the final direct link.
  const resolvedFullPdfUrl = await resolveRepositoryPdfUrl(fullPdfUrl);

  // Normalize URL to fix common issues (e.g. bioRxiv landing pages)
  const pdfUrl = normalizePdfUrl(resolvedFullPdfUrl);

  // Check Blocklist before first attempt
  try {
    const urlObj = new URL(pdfUrl);
    if (urlObj.hostname.includes('doi.org')) {
      // USER REQUEST: Never try to fetch from doi.org directly as it is just a resolver
      // Throwing a 400 or generic error here will cause the frontend to fail gracefully
      // and show the "Read on Publisher" button.
      // We DO NOT record this as a blocked domain because it's a structural limitation, not a block.
      console.log(`[pdf-proxy] 🛑 Skipping DOI fetch: ${pdfUrl} (Resolver only)`);
      throw new Error('DOI Resolver URL - Cannot fetch PDF directly');
    }

    if (attempt === 1) {
      const blocked = await isDomainBlocked(pdfUrl);
      if (blocked) {
        throw new Error(`HTTP Error 403: Forbidden (Known Blocked Domain: ${urlObj.hostname})`);
      }
    }
  } catch (e: any) {
    // Re-throw if it is our specific DOI error or blocked error
    if (e.message.includes('DOI Resolver') || e.message.includes('Known Blocked Domain')) {
      throw e;
    }
    // Otherwise ignore URL parsing errors (let fetch fail naturally)
  }

  try {
    console.log(`[pdf-proxy] Fetching PDF (attempt ${attempt}/${maxAttempts}):`, pdfUrl);

    const userAgent = getRandomUserAgent();
    const cookies = getCookiesForUrl(pdfUrl);

    const headers: Record<string, string> = {
      'User-Agent': userAgent,
      'Accept': 'application/pdf,text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
      'Accept-Encoding': 'gzip, deflate, br',
      'Referer': new URL(pdfUrl).origin,
      'Sec-Fetch-Dest': 'document',
      'Sec-Fetch-Mode': 'navigate',
      'Sec-Fetch-Site': 'cross-site',
      'Sec-Fetch-User': '?1',
      'Upgrade-Insecure-Requests': '1',
      'Cache-Control': 'no-cache',
    };

    if (cookies) {
      headers['Cookie'] = cookies;
    }

    // safeFetch follows redirects itself, re-checking every hop, so a public URL
    // cannot bounce the proxy onto an internal address.
    const response = await safeFetch(pdfUrl, { headers });

    // Save any cookies for future requests
    saveCookiesFromResponse(pdfUrl, response);

    const contentType = response.headers.get('content-type') || '';

    // Check for success
    if (response.ok) {
      // Simple check if we actually got a PDF (or binary stream), not HTML
      if (contentType.includes('text/html')) {
        console.error(`[pdf-proxy] Received HTML instead of PDF from ${pdfUrl}`);

        // SMART RECOVERY: Check if we were redirected to a bioRxiv landing page
        // The original URL might have been a DOI (doi.org/...) which redirected to biorxiv.org/...
        const finalUrl = response.url;
        if (finalUrl && finalUrl !== pdfUrl) {
          console.log(`[pdf-proxy] Redirect detected: ${pdfUrl} -> ${finalUrl}`);
          const normalizedFinal = normalizePdfUrl(finalUrl);

          // If normalization changed the URL (e.g. added .full.pdf), try one more time with the NEW url
          if (normalizedFinal !== finalUrl) {
            console.log(`[pdf-proxy] 🔄 Smart Recovery: Attempting to fetch normalized redirect URL: ${normalizedFinal}`);
            return fetchPDFWithRetry(paperId, normalizedFinal, attempt); // Don't increment attempt, this is a recovery step
          }
        }

        if (response.status === 429) {
          throw new Error('Rate limit exceeded (429)');
        }

        const hostname = new URL(pdfUrl).hostname;
        const isCoreService = hostname.includes('arxiv.org') ||
          hostname.includes('biorxiv.org') ||
          hostname.includes('medrxiv.org');

        if (!isCoreService) {
          // Record non-core domains as blocked — they serve HTML, not PDFs
          await recordBlockedDomain(pdfUrl, 200);
          const htmlError = new Error(`Received HTML content instead of PDF (Known Blocked Domain: ${hostname})`);
          // @ts-expect-error - Custom property
          htmlError.noRetry = true;
          throw htmlError;
        }

        // Core services (arXiv etc.) may return HTML temporarily (rate limiting)
        // Don't block them permanently, just fail this request
        throw new Error(`Received HTML content instead of PDF from ${hostname}`);
      }

      const blob = await response.arrayBuffer();
      console.log('[pdf-proxy] PDF fetched successfully, size:', blob.byteLength);

      return blob;
    }

    // Handle non-200 responses
    console.error(`[pdf-proxy] Request failed (attempt ${attempt}/${maxAttempts}):`, response.status, response.statusText);

    // RATE LIMITING (429) - Do NOT block the domain, just backoff
    if (response.status === 429) {
      console.warn(`[pdf-proxy] Rate limit exceeded (429) for ${pdfUrl} - Backing off but NOT blocking domain.`);
      // Fall through to 429 handler below
    } else {
      // AGGRESSIVE BLOCKING POLICY: Block on ANY other non-200 error
      console.warn(`[pdf-proxy] ${response.status} Error from ${pdfUrl} - Recording blocked domain (Policy: Strict Blocking)...`);
      try {
        await recordBlockedDomain(pdfUrl, response.status);
        console.log(`[pdf-proxy] ✅ DATABASE UPDATE SUCCESSFUL: Recorded blocked domain for ${new URL(pdfUrl).hostname} (Status: ${response.status})`);
      } catch (dbError) {
        console.error(`[pdf-proxy] ❌ CRITICAL: Failed to record blocked domain for ${pdfUrl}`, dbError);
      }

      const error = new Error(`HTTP Error ${response.status}: ${response.statusText}`);
      // @ts-expect-error - Custom property
      error.status = response.status;
      // @ts-expect-error - Custom property
      error.noRetry = true; // Stop retries immediately for blocked domains
      throw error;
    }

    // 429: report it with the publisher's Retry-After; the caller applies the back-off.
    if (response.status === 429) {
      const error = new Error('Rate limiting detected (429)');
      // @ts-expect-error - Custom property
      error.status = 429;
      // @ts-expect-error - Custom property
      error.retryAfter = Number(response.headers.get('retry-after')) || undefined;
      // @ts-expect-error - Custom property
      error.noRetry = true;
      throw error;
    }

    throw new Error(`HTTP Error ${response.status}: ${response.statusText}`);

  } catch (error: any) {
    // Check if we should skip retry
    if (error.noRetry) {
      throw error;
    }

    console.error(`[pdf-proxy] Error fetching PDF (attempt ${attempt}/${maxAttempts}):`, error);

    // Retry on network errors or non-fatal HTTP errors
    if (attempt < maxAttempts) {
      const backoffDelay = Math.pow(2, attempt) * 1000;
      console.log(`[pdf-proxy] Retrying in ${backoffDelay}ms...`);
      await new Promise(resolve => setTimeout(resolve, backoffDelay));
      return fetchPDFWithRetry(paperId, fullPdfUrl, attempt + 1);
    }

    throw error;
  }
}


// Lightweight Range request forwarder - bypasses rate limiting and retry logic
async function fetchPDFRange(
  fullPdfUrl: string,
  rangeHeader: string
): Promise<{ buffer: ArrayBuffer; status: number; responseHeaders: Record<string, string> }> {
  const resolvedUrl = await resolveRepositoryPdfUrl(fullPdfUrl);
  const pdfUrl = normalizePdfUrl(resolvedUrl);

  const urlObj = new URL(pdfUrl);
  if (urlObj.hostname.includes('doi.org')) {
    throw new Error('DOI Resolver URL - Cannot fetch PDF directly');
  }

  const blocked = await isDomainBlocked(pdfUrl);
  if (blocked) {
    throw new Error(`Known Blocked Domain: ${urlObj.hostname}`);
  }

  const userAgent = getRandomUserAgent();
  const cookies = getCookiesForUrl(pdfUrl);

  const headers: Record<string, string> = {
    'User-Agent': userAgent,
    'Accept': 'application/pdf,*/*',
    'Accept-Language': 'en-US,en;q=0.9',
    'Range': rangeHeader,
    'Referer': urlObj.origin,
  };

  if (cookies) {
    headers['Cookie'] = cookies;
  }

  const response = await safeFetch(pdfUrl, { headers });
  saveCookiesFromResponse(pdfUrl, response);

  if (!response.ok && response.status !== 206) {
    throw new Error(`HTTP Error ${response.status}: ${response.statusText}`);
  }

  const buffer = await response.arrayBuffer();
  const responseHeaders: Record<string, string> = {
    'Content-Type': 'application/pdf',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Expose-Headers': 'Content-Range, Accept-Ranges, Content-Length',
  };

  if (response.status === 206) {
    const contentRange = response.headers.get('content-range');
    if (contentRange) responseHeaders['Content-Range'] = contentRange;
    responseHeaders['Accept-Ranges'] = 'bytes';
    responseHeaders['Content-Length'] = String(buffer.byteLength);
  } else {
    // Upstream returned 200 (doesn't support Range) - return full content
    responseHeaders['Content-Length'] = String(buffer.byteLength);
    const acceptRanges = response.headers.get('accept-ranges');
    if (acceptRanges) responseHeaders['Accept-Ranges'] = acceptRanges;
  }

  return { buffer, status: response.status === 206 ? 206 : 200, responseHeaders };
}

export async function HEAD(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const paperId = searchParams.get('paperId');
  const pdfUrl = searchParams.get('pdfUrl');

  if (!paperId) {
    return new NextResponse(null, { status: 400 });
  }

  // pdfUrl comes straight from the query string: refuse anything that is not a
  // public http(s) address before any work is done on its behalf.
  if (pdfUrl && !isPublicHttpUrl(pdfUrl)) {
    return new NextResponse(null, { status: 400 });
  }

  try {
    // Demo PDFs
    if (paperId in DEMO_PDFS) {
      const filename = DEMO_PDFS[paperId];
      const filePath = join(process.cwd(), 'public', filename);
      const stats = await stat(filePath);
      return new NextResponse(null, {
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Length': String(stats.size),
          'Accept-Ranges': 'bytes',
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Expose-Headers': 'Content-Range, Accept-Ranges, Content-Length',
        },
      });
    }

    // User-uploaded PDFs - redirect (Supabase handles HEAD natively)
    const shortWorkId = paperId.replace(/^https:\/\/openalex\.org\//, '');
    const uploadedPath = await getUploadedPdfPath(shortWorkId);
    if (uploadedPath) {
      const storageUrl = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/user-pdfs/${uploadedPath}`;
      return NextResponse.redirect(storageUrl);
    }

    // Already downloaded: answer from memory.
    const cachedPdf = pdfUrl ? pdfCache.get(pdfUrl) : undefined;
    if (cachedPdf) {
      return new NextResponse(null, {
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Length': String(cachedPdf.byteLength),
          'Accept-Ranges': 'bytes',
          'Cache-Control': PDF_CACHE_CONTROL,
          'X-PDF-Cache': 'HIT',
          ...CORS_HEADERS,
        },
      });
    }

    // Upstream PDFs - HEAD request
    if (pdfUrl) {
      const resolvedUrl = await resolveRepositoryPdfUrl(pdfUrl);
      const normalizedUrl = normalizePdfUrl(resolvedUrl);
      const response = await safeFetch(normalizedUrl, {
        method: 'HEAD',
        headers: { 'User-Agent': getRandomUserAgent() },
      });

      return new NextResponse(null, {
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Length': response.headers.get('content-length') || '0',
          'Accept-Ranges': response.headers.get('accept-ranges') || 'bytes',
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Expose-Headers': 'Content-Range, Accept-Ranges, Content-Length',
        },
      });
    }

    return new NextResponse(null, { status: 400 });
  } catch {
    return new NextResponse(null, { status: 500 });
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

  // pdfUrl comes straight from the query string. Without this check the proxy
  // would fetch loopback, cloud-metadata or private-network addresses for any
  // caller and return the response. (Redirects and DNS are re-checked per hop
  // by safeFetch.)
  if (pdfUrl && !isPublicHttpUrl(pdfUrl)) {
    return NextResponse.json({ error: 'Invalid pdfUrl' }, { status: 400 });
  }

  const rangeHeader = request.headers.get('range');

  try {
    // Check if this is a demo paper - serve from local files (no rate limiting needed)
    if (paperId in DEMO_PDFS) {
      const filename = DEMO_PDFS[paperId];
      const filePath = join(process.cwd(), 'public', filename);
      const pdfBuffer = await readFile(filePath);

      if (rangeHeader) {
        // Serve partial content for Range requests
        const totalSize = pdfBuffer.byteLength;
        const parts = rangeHeader.replace(/bytes=/, '').split('-');
        const start = parseInt(parts[0], 10);
        const end = parts[1] ? parseInt(parts[1], 10) : totalSize - 1;
        const chunk = pdfBuffer.slice(start, end + 1);

        return new NextResponse(chunk, {
          status: 206,
          headers: {
            'Content-Type': 'application/pdf',
            'Content-Range': `bytes ${start}-${end}/${totalSize}`,
            'Content-Length': String(chunk.byteLength),
            'Accept-Ranges': 'bytes',
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Expose-Headers': 'Content-Range, Accept-Ranges, Content-Length',
          },
        });
      }

      return new NextResponse(pdfBuffer, {
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Length': String(pdfBuffer.byteLength),
          'Accept-Ranges': 'bytes',
          'Cache-Control': 'public, max-age=31536000, immutable',
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Expose-Headers': 'Content-Range, Accept-Ranges, Content-Length',
        },
      });
    }

    // Check if there's a user-uploaded PDF for this work
    // paperId could be full OpenAlex URL or short ID
    const shortWorkId = paperId.replace(/^https:\/\/openalex\.org\//, '');
    const uploadedPath = await getUploadedPdfPath(shortWorkId);
    if (uploadedPath) {
      // User-uploaded PDF exists - redirect to Supabase Storage URL
      const storageUrl = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/user-pdfs/${uploadedPath}`;
      return NextResponse.redirect(storageUrl);
    }

    if (!pdfUrl) {
      return NextResponse.json({ error: 'No PDF URL provided. Proxy requires an explicit PDF URL.' }, { status: 400 });
    }

    // 1. Already in memory: full file or any byte range, no upstream request.
    const cached = pdfCache.get(pdfUrl);
    if (cached) {
      return pdfResponse(cached, rangeHeader, 'HIT');
    }

    // 2. The publisher told us to slow down for this URL: say so, with the wait.
    const wait = backoffSeconds(pdfUrl);
    if (wait > 0) {
      return NextResponse.json(
        { error: 'The publisher is rate limiting requests for this PDF. Try again shortly.', retryAfter: wait },
        { status: 429, headers: { 'Retry-After': String(wait), 'Cache-Control': 'no-store' } },
      );
    }

    // 3. Byte-range request for a PDF we do not have yet.
    if (rangeHeader) {
      // A download of this file is already running: wait for it and slice.
      const pending = pdfCache.pending(pdfUrl);
      if (pending) {
        try {
          return pdfResponse(await pending, rangeHeader, 'MISS');
        } catch (error) {
          return pdfErrorResponse(error, pdfUrl);
        }
      }

      // Fetch the whole file in the background so the rest of the ranges pdf.js
      // is about to ask for come from memory. Forwarding every range to the
      // publisher is what got us rate limited.
      if (!((uncacheable.get(pdfUrl) ?? 0) > Date.now())) {
        void loadPdf(paperId, pdfUrl).catch(() => {});
      }

      // Meanwhile answer this one range straight from the publisher, so the
      // first page is not held up by the full download.
      try {
        const { buffer, status, responseHeaders } = await fetchPDFRange(pdfUrl, rangeHeader);
        return new NextResponse(buffer, { status, headers: { ...responseHeaders, 'X-PDF-Cache': 'MISS' } });
      } catch (error) {
        return pdfErrorResponse(error, pdfUrl);
      }
    }

    // 4. Whole file: one download per URL, shared by everyone asking for it.
    try {
      const { buffer, hit } = await loadPdf(paperId, pdfUrl);
      return pdfResponse(buffer, null, hit ? 'HIT' : 'MISS');
    } catch (error) {
      return pdfErrorResponse(error, pdfUrl);
    }
  } catch (error: any) {
    console.error('[pdf-proxy] Error in GET handler:', error);
    return pdfErrorResponse(error, pdfUrl ?? '');
  }
}
