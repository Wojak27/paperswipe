/**
 * Unpaywall API Integration
 *
 * Unpaywall provides free access to open access research papers and their PDFs.
 * It's a database of 30+ million free scholarly articles aggregated from thousands
 * of journals and repositories worldwide.
 *
 * API Details:
 * - Endpoint: https://api.unpaywall.org/v2/{doi}
 * - Rate Limit: 100,000 requests/day (very generous)
 * - Authentication: Email required (no API key)
 * - Coverage: 30M+ papers with open access status
 * - Speed: Very fast, no rate limiting issues
 *
 * Documentation: https://unpaywall.org/products/api
 */

export interface UnpaywallLocation {
  url: string;
  url_for_pdf?: string;
  url_for_landing_page?: string;
  version?: 'publishedVersion' | 'acceptedVersion' | 'submittedVersion';
  license?: string;
  host_type?: 'publisher' | 'repository';
  is_best?: boolean;
}

export interface UnpaywallResponse {
  doi: string;
  doi_url: string;
  title?: string;
  is_oa: boolean;
  best_oa_location?: UnpaywallLocation | null;
  first_oa_location?: UnpaywallLocation | null;
  oa_locations?: UnpaywallLocation[];
  year?: number;
  genre?: string;
  journal_name?: string;
  journal_issns?: string;
  publisher?: string;
  updated?: string;
}

/**
 * Make request to Unpaywall API
 */
async function unpaywallFetch(doi: string): Promise<UnpaywallResponse | null> {
  const email = process.env.UNPAYWALL_EMAIL || process.env.NEXT_PUBLIC_APP_URL || 'user@example.com';

  // Clean DOI (remove URL prefix if present)
  const cleanDoi = doi.replace(/^https?:\/\/doi\.org\//, '');
  console.log(`[Unpaywall] Cleaned DOI: "${cleanDoi}" (original: "${doi}")`);

  const url = `https://api.unpaywall.org/v2/${encodeURIComponent(cleanDoi)}?email=${encodeURIComponent(email)}`;
  console.log(`[Unpaywall] Fetching: ${url}`);

  try {
    const response = await fetch(url, {
      cache: 'no-store', // Disable Next.js caching to avoid stale data
      signal: AbortSignal.timeout(5000), // 5 second timeout
    });

    if (response.status === 404) {
      // DOI not found in Unpaywall database - this is expected for many papers
      return null;
    }

    if (!response.ok) {
      throw new Error(`Unpaywall API error: ${response.status} ${response.statusText}`);
    }

    return response.json();
  } catch (error) {
    console.error(`[Unpaywall] Error fetching DOI ${cleanDoi}:`, error);
    return null;
  }
}

/**
 * Enrich a paper with Unpaywall PDF URL by DOI lookup
 * Returns the best PDF URL if found, or null
 *
 * @param doi - The DOI of the paper to look up
 * @returns PDF URL if available, or null
 */
export async function enrichPdfUrl(doi: string): Promise<string | null> {
  const startTime = Date.now();
  console.log(`[Unpaywall] enrichPdfUrl() called with DOI: ${doi}`);

  try {
    const data = await unpaywallFetch(doi);

    if (!data) {
      const elapsed = Date.now() - startTime;
      console.log(`[Unpaywall]   ✗ No data found after ${elapsed}ms`);
      return null;
    }

    console.log(`[Unpaywall]   → is_oa: ${data.is_oa}`);

    if (!data.is_oa) {
      const elapsed = Date.now() - startTime;
      console.log(`[Unpaywall]   ✗ Not open access after ${elapsed}ms`);
      return null;
    }

    // Try best_oa_location first (Unpaywall's recommended source)
    if (data.best_oa_location?.url_for_pdf) {
      const elapsed = Date.now() - startTime;
      const pdfUrl = data.best_oa_location.url_for_pdf;
      console.log(`[Unpaywall]   ✓ Success via best_oa_location in ${elapsed}ms: ${pdfUrl.substring(0, 80)}...`);
      console.log(`[Unpaywall]     Version: ${data.best_oa_location.version}, Host: ${data.best_oa_location.host_type}`);
      return pdfUrl;
    }

    // Fallback to first_oa_location
    if (data.first_oa_location?.url_for_pdf) {
      const elapsed = Date.now() - startTime;
      const pdfUrl = data.first_oa_location.url_for_pdf;
      console.log(`[Unpaywall]   ✓ Success via first_oa_location in ${elapsed}ms: ${pdfUrl.substring(0, 80)}...`);
      return pdfUrl;
    }

    // Try any oa_locations as last resort
    if (data.oa_locations && data.oa_locations.length > 0) {
      for (const location of data.oa_locations) {
        if (location.url_for_pdf) {
          const elapsed = Date.now() - startTime;
          const pdfUrl = location.url_for_pdf;
          console.log(`[Unpaywall]   ✓ Success via oa_locations in ${elapsed}ms: ${pdfUrl.substring(0, 80)}...`);
          return pdfUrl;
        }
      }
    }

    const elapsed = Date.now() - startTime;
    console.log(`[Unpaywall]   ✗ No PDF URL found (is_oa=true but no url_for_pdf) after ${elapsed}ms`);
    return null;
  } catch (error) {
    const elapsed = Date.now() - startTime;
    console.error(`[Unpaywall]   ✗ Error after ${elapsed}ms:`, error);
    return null;
  }
}
