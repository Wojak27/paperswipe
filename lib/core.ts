/**
 * CORE API Integration
 *
 * CORE (COnnecting REpositories) is an aggregator of open access research papers
 * providing access to millions of full-text PDFs from repositories worldwide.
 *
 * API Details:
 * - Endpoint: https://api.core.ac.uk/v3
 * - Rate Limit: 1,000 requests/day (free), 25 requests/minute
 * - Authentication: API key required (free registration)
 * - Coverage: 405M+ papers, 42M+ with full-text PDFs
 *
 * Documentation: https://api.core.ac.uk/docs/v3
 */

export interface CorePaper {
  id: string;
  doi?: string;
  title: string;
  abstract?: string;
  authors?: Array<{ name: string }>;
  yearPublished?: number;
  downloadUrl?: string; // Direct PDF download URL
  sourceFulltextUrls?: string[]; // Alternative full-text URLs
  fulltextStatus?: 'enabled' | 'disabled';
  language?: string;
  publisher?: string;
  links?: Array<{ type: string; url: string }>;
}

interface CoreSearchResponse {
  totalHits: number;
  results: CorePaper[];
  scrollId?: string;
}

/**
 * Rate limiter for CORE API
 * Free tier: 1,000 tokens/day, 25 requests/minute
 */
class CoreRateLimiter {
  private lastRequestTime = 0;
  private minInterval = 2500; // ~25 requests/minute = 1 request per 2.4s

  async throttle(): Promise<void> {
    const now = Date.now();
    const timeSinceLastRequest = now - this.lastRequestTime;

    if (timeSinceLastRequest < this.minInterval) {
      const delay = this.minInterval - timeSinceLastRequest;
      await new Promise(resolve => setTimeout(resolve, delay));
    }

    this.lastRequestTime = Date.now();
  }
}

const rateLimiter = new CoreRateLimiter();

/**
 * Build CORE API URL with authentication
 */
function buildCoreUrl(endpoint: string, params: Record<string, string | number> = {}): string {
  const url = new URL(`https://api.core.ac.uk/v3${endpoint}`);

  // Add query parameters
  Object.entries(params).forEach(([key, value]) => {
    url.searchParams.append(key, String(value));
  });

  return url.toString();
}

/**
 * Make authenticated request to CORE API
 */
async function coreFetch(endpoint: string, params: Record<string, string | number> = {}): Promise<any> {
  await rateLimiter.throttle();

  const apiKey = process.env.CORE_API_KEY;
  if (!apiKey) {
    console.warn('[CORE] No API key found, requests will be rate-limited');
  }

  const url = buildCoreUrl(endpoint, params);

  const headers: HeadersInit = {
    'Content-Type': 'application/json',
  };

  if (apiKey) {
    headers['Authorization'] = `Bearer ${apiKey}`;
  }

  const response = await fetch(url, {
    headers,
    cache: 'no-store', // Disable Next.js caching to avoid stale data
  });

  if (!response.ok) {
    throw new Error(`CORE API error: ${response.status} ${response.statusText}`);
  }

  return response.json();
}

/**
 * Search for papers by DOI
 */
export async function searchByDoi(doi: string): Promise<CorePaper | null> {
  try {
    console.log(`[CORE] Searching by DOI: ${doi}`);

    // Clean DOI (remove URL prefix if present)
    const cleanDoi = doi.replace(/^https?:\/\/doi\.org\//, '');

    const data: CoreSearchResponse = await coreFetch('/search/outputs', {
      q: `doi:"${cleanDoi}"`,
      limit: 1,
    });

    if (data.results && data.results.length > 0) {
      console.log(`[CORE] Found paper with DOI: ${doi}`);
      return data.results[0];
    }

    console.log(`[CORE] No results for DOI: ${doi}`);
    return null;
  } catch (error) {
    console.error(`[CORE] Error searching by DOI:`, error);
    return null;
  }
}

/**
 * Search for papers by title (fuzzy matching)
 */
export async function searchByTitle(title: string, limit = 5): Promise<CorePaper[]> {
  try {
    console.log(`[CORE] Searching by title: ${title}`);

    // Escape special characters and use title field search
    const cleanTitle = title.replace(/[:"]/g, ' ').trim();

    const data: CoreSearchResponse = await coreFetch('/search/outputs', {
      q: `title:"${cleanTitle}"`,
      limit,
    });

    console.log(`[CORE] Found ${data.results?.length || 0} results for title: ${title}`);
    return data.results || [];
  } catch (error) {
    console.error(`[CORE] Error searching by title:`, error);
    return [];
  }
}

/**
 * Search for papers with full-text available
 */
export async function searchWithFulltext(
  query: string,
  limit = 10,
  offset = 0
): Promise<{ papers: CorePaper[]; totalHits: number }> {
  try {
    console.log(`[CORE] Searching with full-text: ${query}`);

    // Add full-text existence requirement to query
    const fulltextQuery = `(${query}) AND _exists_:fullText`;

    const data: CoreSearchResponse = await coreFetch('/search/outputs', {
      q: fulltextQuery,
      limit,
      offset,
    });

    console.log(`[CORE] Found ${data.totalHits} papers with full-text`);
    return {
      papers: data.results || [],
      totalHits: data.totalHits,
    };
  } catch (error) {
    console.error(`[CORE] Error searching with full-text:`, error);
    return { papers: [], totalHits: 0 };
  }
}

/**
 * Get the best PDF URL from a CORE paper
 */
export function getBestPdfUrl(paper: CorePaper): string | null {
  // Prioritize direct download URL
  if (paper.downloadUrl) {
    return paper.downloadUrl;
  }

  // Try source full-text URLs
  if (paper.sourceFulltextUrls && paper.sourceFulltextUrls.length > 0) {
    // Filter for likely PDF URLs
    const pdfUrls = paper.sourceFulltextUrls.filter(url =>
      url.toLowerCase().includes('.pdf') ||
      url.toLowerCase().includes('/pdf/')
    );

    if (pdfUrls.length > 0) {
      return pdfUrls[0];
    }

    // Return first source URL as fallback
    return paper.sourceFulltextUrls[0];
  }

  return null;
}

/**
 * Enrich a paper with CORE PDF URL by DOI lookup
 * Returns the best PDF URL if found, or null
 */
export async function enrichPdfUrl(doi?: string, title?: string): Promise<string | null> {
  const startTime = Date.now();
  console.log(`[CORE] enrichPdfUrl() called with DOI: ${doi || 'NONE'}, Title: ${title ? title.substring(0, 50) + '...' : 'NONE'}`);

  try {
    // Try DOI lookup first (most reliable)
    if (doi) {
      console.log(`[CORE]   → Searching by DOI...`);
      const paper = await searchByDoi(doi);
      if (paper) {
        console.log(`[CORE]   → Found paper, fulltextStatus: ${paper.fulltextStatus}`);
        if (paper.fulltextStatus === 'enabled') {
          const pdfUrl = getBestPdfUrl(paper);
          if (pdfUrl) {
            const elapsed = Date.now() - startTime;
            console.log(`[CORE]   ✓ Success via DOI in ${elapsed}ms: ${pdfUrl.substring(0, 80)}...`);
            return pdfUrl;
          } else {
            console.log(`[CORE]   ✗ Paper found but no PDF URL available`);
          }
        }
      } else {
        console.log(`[CORE]   ✗ No paper found for DOI`);
      }
    }

    // Fallback to title search
    if (title) {
      console.log(`[CORE]   → Fallback: searching by title...`);
      const papers = await searchByTitle(title, 1);
      if (papers.length > 0) {
        console.log(`[CORE]   → Found ${papers.length} papers, checking first match...`);
        if (papers[0].fulltextStatus === 'enabled') {
          const pdfUrl = getBestPdfUrl(papers[0]);
          if (pdfUrl) {
            const elapsed = Date.now() - startTime;
            console.log(`[CORE]   ✓ Success via title in ${elapsed}ms: ${pdfUrl.substring(0, 80)}...`);
            return pdfUrl;
          }
        }
      } else {
        console.log(`[CORE]   ✗ No papers found for title`);
      }
    }

    const elapsed = Date.now() - startTime;
    console.log(`[CORE]   ✗ No PDF found after ${elapsed}ms`);
    return null;
  } catch (error) {
    const elapsed = Date.now() - startTime;
    console.error(`[CORE]   ✗ Error after ${elapsed}ms:`, error);
    return null;
  }
}
