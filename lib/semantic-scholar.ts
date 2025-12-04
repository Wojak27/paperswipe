/**
 * Semantic Scholar API Integration
 *
 * Provides access to 200M+ papers including:
 * - arXiv papers with citation data
 * - CVF papers (CVPR, ICCV, WACV)
 * - ACM publications
 *
 * Rate limit: 1 req/sec with API key (higher limits available on request)
 * API Documentation: https://api.semanticscholar.org/api-docs/graph
 */

const SEMANTIC_SCHOLAR_BASE_URL = 'https://api.semanticscholar.org/graph/v1';

// Rate limiter: 1 request per second (with API key)
const RATE_LIMIT_DELAY = 1000; // ms (changed from 100ms to 1000ms for API key limits)
let lastRequestTime = 0;

interface SemanticScholarPaper {
  paperId: string;
  externalIds?: {
    ArXiv?: string;
    DOI?: string;
    CorpusId?: number;
    ACL?: string;
    PubMed?: string;
  };
  title?: string;
  abstract?: string;
  venue?: string;
  year?: number;
  publicationDate?: string;
  referenceCount?: number;
  citationCount?: number;
  influentialCitationCount?: number;
  isOpenAccess?: boolean;
  openAccessPdf?: {
    url: string;
    status: 'GOLD' | 'GREEN' | 'BRONZE' | 'CLOSED';
  };
  fieldsOfStudy?: string[];
  publicationTypes?: string[];
  authors?: Array<{
    authorId: string;
    name: string;
  }>;
}

interface SemanticScholarReference {
  paperId: string;
  externalIds?: {
    ArXiv?: string;
    DOI?: string;
  };
  title?: string;
  contexts?: string[];
  intents?: string[];
}

interface SemanticScholarCitation {
  paperId: string;
  externalIds?: {
    ArXiv?: string;
    DOI?: string;
  };
  title?: string;
  contexts?: string[];
  intents?: string[];
}

interface SemanticScholarResponse {
  paperId: string;
  externalIds?: {
    ArXiv?: string;
    DOI?: string;
  };
  title?: string;
  references?: SemanticScholarReference[];
  citations?: SemanticScholarCitation[];
  referenceCount?: number;
  citationCount?: number;
}

/**
 * Rate limiter to respect API limits
 * Adds API key if available for higher rate limits
 */
async function rateLimitedFetch(url: string, options?: RequestInit): Promise<Response> {
  const now = Date.now();
  const timeSinceLastRequest = now - lastRequestTime;

  if (timeSinceLastRequest < RATE_LIMIT_DELAY) {
    await new Promise(resolve => setTimeout(resolve, RATE_LIMIT_DELAY - timeSinceLastRequest));
  }

  lastRequestTime = Date.now();

  // Add API key if available
  const headers: HeadersInit = {
    ...options?.headers,
  };

  if (process.env.SEMANTIC_SCHOLAR_API_KEY) {
    headers['x-api-key'] = process.env.SEMANTIC_SCHOLAR_API_KEY;
  }

  return fetch(url, { ...options, headers });
}

/**
 * Fetch paper data from Semantic Scholar by arXiv ID
 */
export async function fetchPaperByArxivId(
  arxivId: string
): Promise<SemanticScholarPaper | null> {
  try {
    // Clean arXiv ID (remove 'arXiv:' prefix if present)
    const cleanId = arxivId.replace(/^arXiv:/i, '');

    const url = `${SEMANTIC_SCHOLAR_BASE_URL}/paper/arXiv:${cleanId}?fields=paperId,externalIds,title,abstract,year,referenceCount,citationCount`;

    console.log(`[Semantic Scholar] Fetching paper: arXiv:${cleanId}`);

    const response = await rateLimitedFetch(url);

    if (response.status === 404) {
      console.log(`[Semantic Scholar] Paper not found: arXiv:${cleanId}`);
      return null;
    }

    if (!response.ok) {
      console.error(`[Semantic Scholar] API error: ${response.status} ${response.statusText}`);
      return null;
    }

    const data = await response.json();
    return data;
  } catch (error) {
    console.error(`[Semantic Scholar] Error fetching paper ${arxivId}:`, error);
    return null;
  }
}

/**
 * Citation metadata structure
 */
export interface CitationMetadata {
  id: string;
  title?: string;
}

/**
 * Fetch references (papers cited by this paper) from Semantic Scholar
 * Returns structured data with both ID and title
 */
export async function fetchReferences(
  arxivId: string,
  limit: number = 1000
): Promise<CitationMetadata[]> {
  try {
    const cleanId = arxivId.replace(/^arXiv:/i, '');

    const url = `${SEMANTIC_SCHOLAR_BASE_URL}/paper/arXiv:${cleanId}/references?fields=paperId,externalIds,title&limit=${limit}`;

    console.log(`[Semantic Scholar] Fetching references for: arXiv:${cleanId}`);

    const response = await rateLimitedFetch(url);

    if (response.status === 404) {
      console.log(`[Semantic Scholar] Paper not found: arXiv:${cleanId}`);
      return [];
    }

    if (!response.ok) {
      console.error(`[Semantic Scholar] API error: ${response.status} ${response.statusText}`);
      return [];
    }

    const data = await response.json();
    const references = data.data || [];

    // Extract citation metadata (ID + title)
    const citations: CitationMetadata[] = [];

    for (const ref of references) {
      const citedPaper = ref.citedPaper;
      if (!citedPaper) continue;

      let citationId: string | null = null;

      // Prefer arXiv ID
      if (citedPaper.externalIds?.ArXiv) {
        citationId = citedPaper.externalIds.ArXiv;
      }
      // Then DOI
      else if (citedPaper.externalIds?.DOI) {
        citationId = citedPaper.externalIds.DOI;
      }
      // Finally, use title if available
      else if (citedPaper.title) {
        citationId = citedPaper.title;
      }

      if (citationId) {
        citations.push({
          id: citationId,
          title: citedPaper.title || undefined
        });
      }
    }

    // Deduplicate citations (e.g., same paper with both arXiv ID and DOI)
    const deduplicated = deduplicateCitationsWithMetadata(citations);

    console.log(`[Semantic Scholar] Found ${citations.length} references (${deduplicated.length} unique) for arXiv:${cleanId}`);
    return deduplicated;
  } catch (error) {
    console.error(`[Semantic Scholar] Error fetching references for ${arxivId}:`, error);
    return [];
  }
}

/**
 * Fetch citations (papers that cite this paper) from Semantic Scholar
 */
export async function fetchCitations(
  arxivId: string,
  limit: number = 1000
): Promise<string[]> {
  try {
    const cleanId = arxivId.replace(/^arXiv:/i, '');

    const url = `${SEMANTIC_SCHOLAR_BASE_URL}/paper/arXiv:${cleanId}/citations?fields=paperId,externalIds,title&limit=${limit}`;

    console.log(`[Semantic Scholar] Fetching citations for: arXiv:${cleanId}`);

    const response = await rateLimitedFetch(url);

    if (response.status === 404) {
      console.log(`[Semantic Scholar] Paper not found: arXiv:${cleanId}`);
      return [];
    }

    if (!response.ok) {
      console.error(`[Semantic Scholar] API error: ${response.status} ${response.statusText}`);
      return [];
    }

    const data = await response.json();
    const citations = data.data || [];

    // Extract citation identifiers
    const citingPapers: string[] = [];

    for (const cit of citations) {
      const citingPaper = cit.citingPaper;
      if (!citingPaper) continue;

      // Prefer arXiv ID
      if (citingPaper.externalIds?.ArXiv) {
        citingPapers.push(citingPaper.externalIds.ArXiv);
      }
      // Then DOI
      else if (citingPaper.externalIds?.DOI) {
        citingPapers.push(citingPaper.externalIds.DOI);
      }
      // Finally, use title
      else if (citingPaper.title) {
        citingPapers.push(citingPaper.title);
      }
    }

    console.log(`[Semantic Scholar] Found ${citingPapers.length} citations for arXiv:${cleanId}`);
    return citingPapers;
  } catch (error) {
    console.error(`[Semantic Scholar] Error fetching citations for ${arxivId}:`, error);
    return [];
  }
}

/**
 * Normalize citation identifier to prefer arXiv ID
 * If a paper has both DOI and arXiv ID, we want to use arXiv ID consistently
 */
export function normalizeCitationId(identifier: string): string {
  // Already an arXiv ID - return as is
  if (/^\d{4}\.\d{4,5}(v\d+)?$/.test(identifier)) {
    return identifier;
  }

  // For now, return as-is for DOI and titles
  // In the future, could add API calls to resolve DOI -> arXiv ID
  return identifier;
}

/**
 * Deduplicate citations by normalizing identifiers
 * Merges multiple references to the same paper (e.g., both arXiv ID and DOI)
 */
export function deduplicateCitations(citations: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const citation of citations) {
    const normalized = normalizeCitationId(citation);
    if (!seen.has(normalized)) {
      seen.add(normalized);
      result.push(normalized);
    }
  }

  return result;
}

/**
 * Deduplicate citations with metadata by normalizing identifiers
 * Preserves title information from the first occurrence
 */
export function deduplicateCitationsWithMetadata(citations: CitationMetadata[]): CitationMetadata[] {
  const seen = new Map<string, CitationMetadata>();

  for (const citation of citations) {
    const normalized = normalizeCitationId(citation.id);
    if (!seen.has(normalized)) {
      seen.set(normalized, {
        id: citation.id,
        title: citation.title
      });
    }
  }

  return Array.from(seen.values());
}

/**
 * Extract arXiv ID from paper data (from database)
 */
export function extractArxivId(paper: {
  id?: string;
  arxiv_id?: string;
  url?: string;
}): string | null {
  // Check arxiv_id field
  if (paper.arxiv_id) {
    return paper.arxiv_id;
  }

  // Check if ID is an arXiv ID (format: YYMM.NNNNN or arXiv:YYMM.NNNNN)
  if (paper.id) {
    const arxivPattern = /(?:arXiv:)?(\d{4}\.\d{4,5}(?:v\d+)?)/i;
    const match = paper.id.match(arxivPattern);
    if (match) {
      return match[1];
    }
  }

  // Check URL for arXiv ID
  if (paper.url) {
    const urlPattern = /arxiv\.org\/(?:abs|pdf)\/(\d{4}\.\d{4,5}(?:v\d+)?)/i;
    const match = paper.url.match(urlPattern);
    if (match) {
      return match[1];
    }
  }

  return null;
}

/**
 * Check if Semantic Scholar has data for this paper
 */
export async function hasPaperData(arxivId: string): Promise<boolean> {
  const paper = await fetchPaperByArxivId(arxivId);
  return paper !== null;
}

/**
 * Batch fetch papers (up to 500 at once) - MOST EFFICIENT METHOD
 * Can use arXiv IDs directly: ["arXiv:2301.12345", "arXiv:2301.12346"]
 * This counts as 1 API call regardless of how many papers (up to 500)
 */
export async function batchFetchPapers(
  paperIds: string[],
  fields: string[] = ['paperId', 'externalIds', 'title', 'citationCount', 'referenceCount', 'influentialCitationCount', 'venue', 'year']
): Promise<SemanticScholarPaper[]> {
  if (paperIds.length === 0) {
    return [];
  }

  if (paperIds.length > 500) {
    console.warn(`[Semantic Scholar] Batch size ${paperIds.length} exceeds 500, truncating`);
    paperIds = paperIds.slice(0, 500);
  }

  const url = `${SEMANTIC_SCHOLAR_BASE_URL}/paper/batch?fields=${fields.join(',')}`;

  try {
    const response = await rateLimitedFetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ids: paperIds }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[Semantic Scholar] Batch fetch error (${response.status}):`, errorText);
      throw new Error(`Semantic Scholar API error: ${response.status}`);
    }

    const data = await response.json();

    // Filter out null results (papers not found)
    return (data || []).filter((paper: SemanticScholarPaper | null) => paper !== null);
  } catch (error) {
    console.error('[Semantic Scholar] Batch fetch failed:', error);
    throw error;
  }
}

/**
 * Enrich arXiv papers with citation data from Semantic Scholar
 * Processes papers in batches of 500 for maximum efficiency
 * Returns a map of arxivId -> citation data
 */
export async function enrichArxivPapersWithCitations(
  arxivIds: string[]
): Promise<Map<string, { citationCount: number; referenceCount: number; semanticScholarId: string }>> {
  const enrichmentMap = new Map<string, { citationCount: number; referenceCount: number; semanticScholarId: string }>();

  // Process in batches of 500 (API limit)
  const batchSize = 500;
  for (let i = 0; i < arxivIds.length; i += batchSize) {
    const batch = arxivIds.slice(i, i + batchSize);

    // Format as Semantic Scholar expects: "arXiv:2301.12345"
    const formattedIds = batch.map(id => `arXiv:${id}`);

    try {
      const papers = await batchFetchPapers(formattedIds, [
        'paperId',
        'externalIds',
        'citationCount',
        'referenceCount',
        'influentialCitationCount',
      ]);

      // Map results back to arXiv IDs
      for (const paper of papers) {
        const arxivId = paper.externalIds?.ArXiv;
        if (arxivId && paper.citationCount !== undefined) {
          enrichmentMap.set(arxivId, {
            citationCount: paper.citationCount,
            referenceCount: paper.referenceCount || 0,
            semanticScholarId: paper.paperId,
          });
        }
      }

      console.log(`[Semantic Scholar] Enriched batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(arxivIds.length / batchSize)}: ${papers.length} papers`);

      // Rate limiting is handled by rateLimitedFetch (1 req/sec)
      // No additional delay needed between batches
    } catch (error) {
      console.error(`[Semantic Scholar] Failed to enrich batch starting at ${i}:`, error);
      // Continue with next batch instead of failing entirely
    }
  }

  return enrichmentMap;
}

/**
 * Search papers by query with filters
 * Useful for finding CVF/ACM papers by venue
 */
export async function searchPapers(params: {
  query: string;
  venue?: string;
  year?: string;
  fieldsOfStudy?: string[];
  limit?: number;
  offset?: number;
}): Promise<SemanticScholarPaper[]> {
  const {
    query,
    venue,
    year,
    fieldsOfStudy,
    limit = 100,
    offset = 0,
  } = params;

  const searchParams = new URLSearchParams({
    query,
    limit: limit.toString(),
    offset: offset.toString(),
    fields: 'paperId,externalIds,title,abstract,venue,year,publicationDate,authors,citationCount,openAccessPdf,fieldsOfStudy',
  });

  if (venue) searchParams.append('venue', venue);
  if (year) searchParams.append('year', year);
  if (fieldsOfStudy) fieldsOfStudy.forEach(f => searchParams.append('fieldsOfStudy', f));

  const url = `${SEMANTIC_SCHOLAR_BASE_URL}/paper/search?${searchParams.toString()}`;

  try {
    const response = await rateLimitedFetch(url);

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[Semantic Scholar] Search error (${response.status}):`, errorText);
      throw new Error(`Semantic Scholar API error: ${response.status}`);
    }

    const data = await response.json();
    return data.data || [];
  } catch (error) {
    console.error('[Semantic Scholar] Search failed:', error);
    throw error;
  }
}

/**
 * Get CVF papers (CVPR, ICCV, WACV) from a specific year
 */
export async function getCVFPapers(year: number, limit: number = 1000): Promise<SemanticScholarPaper[]> {
  const venues = ['CVPR', 'ICCV', 'WACV'];
  const allPapers: SemanticScholarPaper[] = [];

  for (const venue of venues) {
    try {
      console.log(`[Semantic Scholar] Fetching ${venue} ${year} papers...`);
      const papers = await searchPapers({
        query: venue,
        venue,
        year: year.toString(),
        limit: Math.min(limit, 100), // API max per request
      });
      allPapers.push(...papers);
      console.log(`[Semantic Scholar] Found ${papers.length} ${venue} papers`);
    } catch (error) {
      console.error(`[Semantic Scholar] Failed to fetch ${venue} papers:`, error);
    }
  }

  return allPapers;
}

export { SemanticScholarPaper };
