/**
 * Semantic Scholar API Integration
 *
 * Free API providing citation data for 200M+ papers including arXiv.
 * Rate limit: 100 requests/second (default), higher with API key
 *
 * API Documentation: https://api.semanticscholar.org/api-docs/graph
 */

const SEMANTIC_SCHOLAR_BASE_URL = 'https://api.semanticscholar.org/graph/v1';

// Rate limiter: ~10 requests/second to be conservative
const RATE_LIMIT_DELAY = 100; // ms
let lastRequestTime = 0;

interface SemanticScholarPaper {
  paperId: string;
  externalIds?: {
    ArXiv?: string;
    DOI?: string;
    CorpusId?: number;
  };
  title?: string;
  abstract?: string;
  venue?: string;
  year?: number;
  referenceCount?: number;
  citationCount?: number;
  influentialCitationCount?: number;
  isOpenAccess?: boolean;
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
 */
async function rateLimitedFetch(url: string, options?: RequestInit): Promise<Response> {
  const now = Date.now();
  const timeSinceLastRequest = now - lastRequestTime;

  if (timeSinceLastRequest < RATE_LIMIT_DELAY) {
    await new Promise(resolve => setTimeout(resolve, RATE_LIMIT_DELAY - timeSinceLastRequest));
  }

  lastRequestTime = Date.now();
  return fetch(url, options);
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
