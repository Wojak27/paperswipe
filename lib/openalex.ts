/**
 * OpenAlex API Integration
 *
 * OpenAlex is a comprehensive, free research metadata database providing access to
 * academic papers from across all domains. This module provides functions to fetch
 * and search papers using the OpenAlex API.
 *
 * API Details:
 * - Endpoint: https://api.openalex.org
 * - Rate Limit: 100,000 requests per day per user
 * - Authentication: None required (free)
 * - Email parameter: Recommended to be added to mailto for "polite pool" access
 * - Response format: JSON
 *
 * Documentation: https://docs.openalex.org/
 */


/**
 * TypeScript interface representing an OpenAlex Work (Paper) object.
 * Based on: https://docs.openalex.org/api-entities/works/work-object
 */
export interface OpenAlexPaper {
  // --- Identifiers ---
  id: string; // OpenAlex ID (e.g., "https://openalex.org/W2741809807")
  doi: string | null; // Canonical DOI
  ids: {
    openalex?: string;
    doi?: string;
    mag?: number;
    pmid?: string;
    pmcid?: string;
  };

  // --- Core Metadata ---
  title: string;
  display_name: string; // Same as title
  publication_year: number;
  publication_date: string; // ISO 8601 date (YYYY-MM-DD)
  type: string; // e.g., "article", "book-chapter", "dataset"
  type_crossref?: string;
  language: string; // ISO 639-1 code (e.g., "en")
  indexed_in: string[]; // e.g., ["arxiv", "crossref", "pubmed"]
  is_retracted: boolean;
  is_paratext: boolean;
  is_xpac: boolean;

  // --- Abstract ---
  /**
   * Encodes words and their positions. 
   * Example: { "The": [0, 15], "study": [1] }
   */
  abstract_inverted_index: { [word: string]: number[] } | null;

  // --- Authorship & Institutions ---
  authorships: Authorship[];
  corresponding_author_ids: string[];
  corresponding_institution_ids: string[];
  countries_distinct_count: number;
  institutions_distinct_count: number;

  // --- Open Access & Locations ---
  open_access: {
    is_oa: boolean;
    oa_status: 'gold' | 'green' | 'hybrid' | 'bronze' | 'diamond' | 'closed';
    oa_url: string | null;
    any_repository_has_fulltext: boolean;
  };
  primary_location: Location | null;
  best_oa_location: Location | null;
  locations: Location[];
  locations_count: number;

  // --- Classification (Topics, Concepts, etc.) ---
  primary_topic: Topic | null;
  topics: (Topic & { score: number })[];
  keywords: { id: string; display_name: string; score: number }[];
  concepts: Concept[];
  mesh: { descriptor_ui: string; descriptor_name: string; qualifier_ui: string; qualifier_name: string; is_major_topic: boolean }[];
  sustainable_development_goals: { id: string; display_name: string; score: number }[];

  // --- Citations & Metrics ---
  cited_by_count: number;
  counts_by_year: { year: number; cited_by_count: number }[];
  citation_normalized_percentile: {
    value: number;
    is_in_top_1_percent: boolean;
    is_in_top_10_percent: boolean;
  } | null;
  fwci: number | null; // Field-weighted Citation Impact

  // --- Funding ---
  funders: { id: string; display_name: string; ror: string }[];
  awards: {
    id: string;
    display_name: string;
    funder_award_id: string;
    funder_id: string;
    funder_display_name: string;
    doi: string | null;
  }[];

  // --- Relationships ---
  referenced_works_count: number;
  referenced_works: string[]; // List of OpenAlex IDs
  related_works: string[]; // List of OpenAlex IDs

  // --- Bibliographic Info ---
  biblio: {
    volume: string | null;
    issue: string | null;
    first_page: string | null;
    last_page: string | null;
  };

  // --- System Metadata ---
  updated_date: string; // ISO 8601 datetime
  created_date: string; // ISO 8601 date
  has_content: {
    pdf: boolean;
    grobid_xml: boolean;
  };
}

// --- Supporting Interfaces ---

export interface Authorship {
  author_position: 'first' | 'middle' | 'last';
  author: {
    id: string;
    display_name: string;
    orcid: string | null;
  };
  institutions: {
    id: string;
    display_name: string;
    ror: string | null;
    country_code: string | null;
    type: string | null;
  }[];
  is_corresponding: boolean;
  raw_author_name: string;
  raw_affiliation_string: string;
}

export interface Location {
  is_oa: boolean;
  landing_page_url: string | null;
  pdf_url: string | null;
  source: Source | null;
  license: string | null;
  version: 'publishedVersion' | 'acceptedVersion' | 'submittedVersion' | null;
  is_accepted: boolean;
  is_published: boolean;
  raw_source_name?: string;
  raw_type?: string;
}

export interface Source {
  id: string;
  display_name: string;
  issn_l: string | null;
  issn: string[] | null;
  host_organization: string | null;
  host_organization_name?: string;
  type: 'journal' | 'repository' | 'conference' | 'ebook platform' | 'book series' | 'metadata' | 'other';
}

export interface Topic {
  id: string;
  display_name: string;
  subfield: { id: string; display_name: string };
  field: { id: string; display_name: string };
  domain: { id: string; display_name: string };
}

export interface Concept {
  id: string;
  wikidata: string | null;
  display_name: string;
  level: number;
  score: number;
}

/**
 * Check if URL is from IEEE (which requires browser/reCAPTCHA)
 */
function isIeeeUrl(url: string): boolean {
  return url.includes('ieeexplore.ieee.org') ||
    url.includes('doi.org/10.1109/') ||
    url.includes('doi.ieeecomputersociety.org');
}

/**
 * Extract PDF URL from OpenAlex work, avoiding IEEE URLs when possible
 */
function getPdfUrl(work: any): string {
  const candidateUrls: string[] = [];

  // Collect all possible PDF URLs
  // User requested to use open_access PDF
  if (work.open_access?.oa_url) {
    candidateUrls.push(work.open_access.oa_url);
  }

  if (work.best_oa_location?.pdf_url) {
    candidateUrls.push(work.best_oa_location.pdf_url);
  }


  if (work.primary_location?.pdf_url) {
    candidateUrls.push(work.primary_location.pdf_url);
  }

  if (work.locations && Array.isArray(work.locations)) {
    work.locations.forEach((loc: any) => {
      if (loc.pdf_url) {
        candidateUrls.push(loc.pdf_url);
      }
    });
  }

  // Prefer arXiv if available (most reliable)
  if (work.ids?.arxiv) {
    const arxivUrl = `https://arxiv.org/pdf/${work.ids.arxiv}.pdf`;
    candidateUrls.unshift(arxivUrl); // Add to front
  }

  // Filter and prioritize: non-IEEE URLs first
  const nonIeeeUrls = candidateUrls.filter(url => !isIeeeUrl(url));
  const ieeeUrls = candidateUrls.filter(url => isIeeeUrl(url));

  // Return first non-IEEE URL, or first IEEE URL if no alternatives
  if (nonIeeeUrls.length > 0) {
    return nonIeeeUrls[0];
  } else if (ieeeUrls.length > 0) {
    return ieeeUrls[0];
  }

  // NOTE: We do NOT fall back to DOI here because a DOI is usually a landing page,
  // not a PDF. If the user wants to "swipe" papers, they need the PDF.
  // This effectively filters out paywalled papers (like Science, Nature) that don't
  // have an OA PDF available.

  return '';
}

/**
 * Extract all unique PDF URLs from OpenAlex work, sorted with non-IEEE URLs first
 */
function getAlternatePdfUrls(work: any): string[] {
  const urls = new Set<string>();
  const primaryPdf = getPdfUrl(work);

  // Helper to add URL if valid and not primary
  const addUrl = (url: string | null | undefined) => {
    if (url && url !== primaryPdf) {
      urls.add(url);
    }
  };

  // Check all locations
  if (work.locations && Array.isArray(work.locations)) {
    work.locations.forEach((loc: any) => {
      addUrl(loc.pdf_url);
    });
  }

  // Check best_oa_location specifically (though usually in locations)
  addUrl(work.best_oa_location?.pdf_url);

  // Check primary_location
  addUrl(work.primary_location?.pdf_url);

  // Fallback arXiv
  if (work.ids?.arxiv) {
    addUrl(`https://arxiv.org/pdf/${work.ids.arxiv}.pdf`);
  }

  // NOTE: We do not add DOI as fallback here either.

  // Sort: non-IEEE URLs first, then IEEE URLs
  const urlArray = Array.from(urls);
  const nonIeee = urlArray.filter(url => !isIeeeUrl(url));
  const ieee = urlArray.filter(url => isIeeeUrl(url));

  return [...nonIeee, ...ieee];
}

/**
 * Rate limiter for OpenAlex API
 * OpenAlex allows 100,000 requests per day per user.
 * We'll be conservative and aim for ~1 request per second (86,400 per day)
 * to leave room for other API consumers if using same email
 */
class OpenAlexRateLimiter {
  private lastRequestTime = 0;
  private minInterval = 1000; // 1 request per second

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

const rateLimiter = new OpenAlexRateLimiter();

/**
 * Build OpenAlex API URL with common parameters
 */
function buildOpenAlexUrl(endpoint: string, params: Record<string, string | number | boolean> = {}): string {
  // Build URL manually to avoid URLSearchParams encoding colons (:) as %3A
  // OpenAlex expects unencoded colons in filter and sort values
  const email = process.env.OPENALEX_EMAIL || 'noreply@paperswipe.co';
  const parts: string[] = [`mailto=${encodeURIComponent(email)}`];

  // For /works queries, always include baseline quality filters
  if (endpoint === '/works') {
    const baseFilters = 'is_retracted:false,has_abstract:true,language:en,type:article|types/preprint|book-chapter';
    const existingFilter = params.filter ? String(params.filter) : '';
    params = { ...params, filter: existingFilter ? `${existingFilter},${baseFilters}` : baseFilters };
  }

  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      parts.push(`${encodeURIComponent(key)}=${String(value)}`);
    }
  });

  return `https://api.openalex.org${endpoint}?${parts.join('&')}`;
}

/**
 * Fetch with retry logic for OpenAlex API
 * Note: Caching is handled separately to avoid Next.js cache size limits (2MB)
 */
async function fetchWithRetry(
  url: string,
  maxRetries = 3
): Promise<Response> {
  let lastError: Error | null = null;

  // Log the exact URL being queried
  console.log(`[OpenAlex] Fetching: ${url}`);

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      await rateLimiter.throttle();
      const response = await fetch(url, {
        // Skip caching to avoid "Failed to set Next.js data cache" errors
        // OpenAlex responses can be large (1-3MB+ for search results)
        cache: 'no-store',
      });

      // Retry on 5xx errors
      if (response.status >= 500 && attempt < maxRetries - 1) {
        console.warn(`OpenAlex API returned ${response.status}, retrying... (attempt ${attempt + 1}/${maxRetries})`);
        await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1)));
        continue;
      }

      // Handle 429 (Too Many Requests) with backoff
      if (response.status === 429 && attempt < maxRetries - 1) {
        const retryAfter = response.headers.get('Retry-After');
        const delay = retryAfter ? parseInt(retryAfter) * 1000 : 5000 * (attempt + 1);
        console.warn(`OpenAlex API rate limited, waiting ${delay}ms before retry...`);
        await new Promise(resolve => setTimeout(resolve, delay));
        continue;
      }

      return response;
    } catch (error) {
      lastError = error as Error;
      if (attempt < maxRetries - 1) {
        console.warn(`OpenAlex API request failed, retrying... (attempt ${attempt + 1}/${maxRetries})`, error);
        await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1)));
        continue;
      }
    }
  }

  throw lastError || new Error('Failed to fetch from OpenAlex API');
}



/**
 * Clean text by stripping HTML tags and fixing capitalization if needed.
 * @param text The text to clean
 * @param isTitle If true, attempts to fix ALL CAPS titles to Title Case
 */
function cleanText(text: string, isTitle: boolean = false): string {
  if (!text) return '';

  // 1. Strip HTML tags (simple regex approach)
  // Replace <tag> with empty string, but keep content for some like <sup> which might be important?
  // User example: "THE [<sup>14</sup>C]DEOXYGLUCOSE..." -> We might want to keep "14C" or similar.
  // Actually, for a card UI, stripping tags is usually safest to avoid layout breaks.
  // Let's replace tags with nothing. 
  // Exception: Maybe convert common entities?
  let cleaned = text.replace(/<[^>]*>/g, '');

  // 2. Decode HTML entities (basic ones)
  cleaned = cleaned
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"');

  // 3. Fix ALL CAPS
  // Heuristic: If > 70% of characters are uppercase, convert to Title Case
  if (isTitle && isAllCaps(cleaned)) {
    cleaned = toTitleCase(cleaned);
  }

  return cleaned.trim();
}

function isAllCaps(text: string): boolean {
  const letters = text.replace(/[^a-zA-Z]/g, '');
  if (letters.length === 0) return false;
  const upper = letters.replace(/[^A-Z]/g, '');
  return (upper.length / letters.length) > 0.8; // > 80% uppercase
}

function toTitleCase(str: string): string {
  const minorWords = /^(a|an|the|and|but|or|for|nor|on|at|to|from|by|with|in|of)$/i;

  return str.toLowerCase().replace(/\w\S*/g, (txt, offset) => {
    if (offset !== 0 && minorWords.test(txt)) {
      return txt.toLowerCase(); // keep minor words lowercase unless first word
    }
    return txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase();
  });
}

/**
 * Map OpenAlex topics to arXiv categories
  */
function mapTopicToArxivCategories(topicName: string): string[] {
  const topic = topicName.toLowerCase();

  // AI/ML related
  if (topic.includes('machine learning') || topic.includes('deep learning')) return ['cs.LG'];
  if (topic.includes('artificial intelligence')) return ['cs.AI'];
  if (topic.includes('neural')) return ['cs.NE'];
  if (topic.includes('nlp') || topic.includes('language')) return ['cs.CL'];
  if (topic.includes('computer vision') || topic.includes('image')) return ['cs.CV'];

  // Biology/Medical
  if (topic.includes('genomics') || topic.includes('genetic')) return ['q-bio.GN'];
  if (topic.includes('neuroscience') || topic.includes('brain')) return ['q-bio.NC'];
  if (topic.includes('molecular') || topic.includes('protein')) return ['q-bio.BM'];
  if (topic.includes('medicine') || topic.includes('disease')) return ['cs.LG', 'q-bio.OT'];

  // Physics/Chemistry
  if (topic.includes('quantum')) return ['quant-ph'];
  if (topic.includes('physics')) return ['physics.gen-ph'];
  if (topic.includes('chemistry')) return ['physics.chem-ph'];

  // Math/Statistics
  if (topic.includes('statistics') || topic.includes('probability')) return ['stat.ML'];
  if (topic.includes('mathematics')) return ['math.GM'];

  // Default
  return ['cs.LG'];
}

/**
 * Map individual concepts to arXiv categories
 */
function mapConceptToCategory(conceptName: string): string | null {
  const concept = conceptName.toLowerCase();

  if (concept.includes('machine learning') || concept.includes('learning')) return 'cs.LG';
  if (concept.includes('deep learning')) return 'cs.LG';
  if (concept.includes('neural')) return 'cs.NE';
  if (concept.includes('nlp') || concept.includes('language model')) return 'cs.CL';
  if (concept.includes('vision') || concept.includes('image')) return 'cs.CV';
  if (concept.includes('ai') || concept.includes('intelligence')) return 'cs.AI';
  if (concept.includes('database')) return 'cs.DB';
  if (concept.includes('security')) return 'cs.CR';

  return null;
}

/**
 * Extract and map OpenAlex topics/concepts to arXiv-like categories
 */
export function extractCategories(work: any): string[] {
  const categories: Set<string> = new Set();

  // First, check if this is an arXiv paper - if so, use its native categories
  if (work.ids?.arxiv) {
    const primaryTopic = work.topics?.[0]?.display_name || '';
    const categories_str = mapTopicToArxivCategories(primaryTopic);
    return categories_str;
  }

  // Try to extract from topics
  if (work.topics && Array.isArray(work.topics)) {
    for (const topic of work.topics.slice(0, 2)) {
      const mapped = mapTopicToArxivCategories(topic.display_name);
      mapped.forEach(cat => categories.add(cat));
    }
  }

  // Try to extract from concepts (more granular)
  if (work.concepts && Array.isArray(work.concepts)) {
    for (const concept of work.concepts.slice(0, 5)) {
      const mapped = mapConceptToCategory(concept.display_name);
      if (mapped) categories.add(mapped);
    }
  }

  // Default categories if nothing else worked
  if (categories.size === 0) {
    categories.add('cs.LG'); // Default to Machine Learning
  }

  return Array.from(categories);
}

/**
 * Get abstract/paper URL
 */
function getAbstractUrl(work: any, openalexId: string): string {
  // arXiv paper
  if (work.ids?.arxiv) {
    return `https://arxiv.org/abs/${work.ids.arxiv}`;
  }

  // DOI URL
  if (work.doi) {
    return `https://doi.org/${work.doi}`;
  }

  // OpenAlex work page
  return `https://openalex.org/W${openalexId}`;
}


/**
 * Search OpenAlex papers by keyword
 */
export async function searchByKeyword(
  query: string,
  _maxResults = 50,
  page = 1
): Promise<OpenAlexPaper[]> {
  const sanitizedQuery = query
    .replace(/["'""`´''""]/g, '')
    .trim();

  if (!sanitizedQuery) {
    console.log('[OpenAlex] Query empty after sanitization, skipping search. Original:', query);
    return [];
  }

  try {
    const url = buildOpenAlexUrl('/works', {
      search: sanitizedQuery,
      page,
    });

    console.log(`[OpenAlex] Searching for: "${sanitizedQuery}"`);
    const response = await fetchWithRetry(url);

    if (!response.ok) {
      throw new Error(`OpenAlex API error: ${response.status}`);
    }

    const data = await response.json();
    const papers = data.results || [];

    console.log(`[OpenAlex] Keyword search "${sanitizedQuery}" found ${papers.length} papers (meta: ${data.meta?.count || 'unknown'} total matches)`);
    return papers;
  } catch (error) {
    console.error(`[OpenAlex] Error searching for "${sanitizedQuery}":`, error);
    return [];
  }
}

/**
 * Search OpenAlex papers by author name
 */
export async function searchByAuthor(
  authorName: string,
  _maxResults = 50,
  page = 1
): Promise<OpenAlexPaper[]> {
  if (!authorName?.trim()) {
    return [];
  }

  try {
    const url = buildOpenAlexUrl('/works', {
      'filter': `authorships.author.display_name.search:${encodeURIComponent(authorName)}`,
      page,
    });

    const response = await fetchWithRetry(url);

    if (!response.ok) {
      throw new Error(`OpenAlex API error: ${response.status}`);
    }

    const data = await response.json();
    const papers = data.results || [];

    console.log(`[OpenAlex] Author search "${authorName}" found ${papers.length} papers`);
    return papers;
  } catch (error) {
    console.error(`[OpenAlex] Error searching for author "${authorName}":`, error);
    return [];
  }
}

/**
 * Fetch papers by publication year
 */
export async function fetchByYear(
  year: number,
  _maxResults = 100,
  page = 1
): Promise<OpenAlexPaper[]> {
  try {
    const url = buildOpenAlexUrl('/works', {
      'filter': `publication_year:${year}`,
      sort: 'cited_by_count:desc',
      page,
    });

    const response = await fetchWithRetry(url);

    if (!response.ok) {
      throw new Error(`OpenAlex API error: ${response.status}`);
    }

    const data = await response.json();
    const papers = data.results || [];

    console.log(`[OpenAlex] Fetched ${papers.length} papers from year ${year}`);
    return papers;
  } catch (error) {
    console.error(`[OpenAlex] Error fetching papers from year ${year}:`, error);
    return [];
  }
}

/**
 * Fetch recent papers (last N days)
 */
export async function fetchRecent(
  daysBack = 7,
  _maxResults = 100
): Promise<OpenAlexPaper[]> {
  try {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - daysBack);
    const startDateStr = startDate.toISOString().split('T')[0];

    const url = buildOpenAlexUrl('/works', {
      'filter': `publication_date:>${startDateStr}`,
      sort: 'publication_date:desc',
    });

    const response = await fetchWithRetry(url);

    if (!response.ok) {
      throw new Error(`OpenAlex API error: ${response.status}`);
    }

    const data = await response.json();
    const papers = data.results || [];

    console.log(`[OpenAlex] Fetched ${papers.length} recent papers from last ${daysBack} days`);
    return papers;
  } catch (error) {
    console.error(`[OpenAlex] Error fetching recent papers:`, error);
    return [];
  }
}

/**
 * Fetch a single paper by OpenAlex ID
 */
export async function fetchById(workId: string): Promise<OpenAlexPaper | null> {
  if (!workId?.trim()) return null;

  try {
    const cleanId = workId.replace(/^W/, '').replace(/^https:\/\/openalex\.org\/W/, '');
    const url = buildOpenAlexUrl(`/works/W${cleanId}`);

    const response = await fetchWithRetry(url);

    if (!response.ok) {
      if (response.status === 404) return null;
      throw new Error(`OpenAlex API error: ${response.status}`);
    }

    const work = await response.json();
    return work;
  } catch (error) {
    console.error(`[OpenAlex] Error fetching work ${workId}:`, error);
    return null;
  }
}

/**
 * Fetch a single paper by arXiv ID (e.g., "2012.13391")
 *
 * OpenAlex does NOT support direct arXiv ID lookups (only DOI, MAG, PMID, PMCID).
 * However, arXiv assigns DOIs in format: 10.48550/arxiv.YYMM.NNNNN
 * We use this DOI to look up the paper.
 */
export async function fetchByArxivId(arxivId: string): Promise<OpenAlexPaper | null> {
  if (!arxivId?.trim()) return null;

  // Clean the arXiv ID (remove any version suffix like v1, v2)
  const cleanArxivId = arxivId.replace(/v\d+$/, '');

  // arXiv DOI format: 10.48550/arxiv.YYMM.NNNNN
  const arxivDoi = `10.48550/arxiv.${cleanArxivId}`;

  // Method 1: Direct lookup by arXiv DOI (most reliable)
  try {
    const url = buildOpenAlexUrl(`/works/https://doi.org/${arxivDoi}`);
    console.log(`[OpenAlex] Fetching by arXiv DOI: ${url}`);

    const response = await fetchWithRetry(url);

    if (response.ok) {
      const work = await response.json();
      console.log(`[OpenAlex] Found paper for arXiv ${arxivId}: ${work.title}`);
      return work;
    }

    if (response.status !== 404) {
      const errorText = await response.text();
      console.error(`[OpenAlex] API error for arXiv DOI ${arxivDoi}: ${response.status} - ${errorText}`);
    }
  } catch (error) {
    console.error(`[OpenAlex] DOI lookup failed for arXiv ${arxivId}:`, error);
  }

  // Method 2: Filter by DOI
  try {
    const filterUrl = buildOpenAlexUrl('/works', {
      filter: `doi:https://doi.org/${arxivDoi}`,
      per_page: 1,
    });
    console.log(`[OpenAlex] Fetching by arXiv DOI filter: ${filterUrl}`);

    const response = await fetchWithRetry(filterUrl);
    if (response.ok) {
      const data = await response.json();
      if (data.results?.length > 0) {
        console.log(`[OpenAlex] Found paper for arXiv ${arxivId} via filter: ${data.results[0].title}`);
        return data.results[0];
      }
    }
  } catch (error) {
    console.error(`[OpenAlex] Filter lookup failed for arXiv ${arxivId}:`, error);
  }

  // Method 3: Search with indexed_in:arxiv filter
  try {
    const searchUrl = buildOpenAlexUrl('/works', {
      search: cleanArxivId,
      filter: 'indexed_in:arxiv',
      per_page: 5,
    });
    console.log(`[OpenAlex] Searching for arXiv ${arxivId} with indexed_in filter`);

    const response = await fetchWithRetry(searchUrl);
    if (response.ok) {
      const data = await response.json();
      // Look for exact match in locations
      for (const result of data.results || []) {
        const hasArxivMatch = result.locations?.some((loc: any) =>
          loc.id?.includes(cleanArxivId) ||
          loc.landing_page_url?.includes(cleanArxivId)
        );
        if (hasArxivMatch) {
          console.log(`[OpenAlex] Found paper for arXiv ${arxivId} via search: ${result.title}`);
          return result;
        }
      }
    }
  } catch (error) {
    console.error(`[OpenAlex] Search failed for arXiv ${arxivId}:`, error);
  }

  console.log(`[OpenAlex] Paper not found for arXiv ID: ${arxivId}`);
  return null;
}

/**
 * Fetch multiple papers by OpenAlex IDs (batch)
 */
export async function fetchByIds(workIds: string[]): Promise<OpenAlexPaper[]> {
  if (!workIds || workIds.length === 0) return [];

  // OpenAlex filter limit is roughly 50-100 items in a pipe-separated list.
  // We'll chunk to 50 to be safe and use parallel requests if needed.
  const batchSize = 50;
  const chunks = [];

  for (let i = 0; i < workIds.length; i += batchSize) {
    chunks.push(workIds.slice(i, i + batchSize));
  }

  const allPapers: OpenAlexPaper[] = [];

  for (const chunk of chunks) {
    try {
      // Clean IDs
      const cleanIds = chunk.map(id =>
        id.replace(/^https:\/\/openalex\.org\//, '') // Keep "W" prefix for filter
      );

      const filter = `openalex_id:${cleanIds.join('|')}`;
      const url = buildOpenAlexUrl('/works', {
        'filter': filter,
        per_page: 50,
      });

      const response = await fetchWithRetry(url);
      if (!response.ok) {
        console.error(`[OpenAlex] Batch fetch failed: ${response.status}`);
        continue; // skip this batch on error
      }

      const data = await response.json();
      if (data.results) {
        allPapers.push(...data.results);
      }
    } catch (error) {
      console.error(`[OpenAlex] Error fetching batch:`, error);
    }
  }

  return allPapers;
}

/**
 * Fetch papers by DOI
 */
export async function fetchByDoi(doi: string): Promise<OpenAlexPaper | null> {
  if (!doi?.trim()) return null;

  try {
    const cleanDoi = doi.replace(/^https:\/\/doi\.org\//, '');
    const url = buildOpenAlexUrl('/works', {
      'filter': `doi:${encodeURIComponent(cleanDoi)}`,
      per_page: 1,
    });

    const response = await fetchWithRetry(url);

    if (!response.ok) {
      throw new Error(`OpenAlex API error: ${response.status}`);
    }

    const data = await response.json();
    if (data.results?.length > 0) {
      return data.results[0];
    }

    return null;
  } catch (error) {
    console.error(`[OpenAlex] Error fetching paper by DOI ${doi}:`, error);
    return null;
  }
}


/**
 * Advanced search with multiple filters
 */
export interface OpenAlexSearchParams {
  keywords?: string;
  author?: string;
  publicationYear?: number;
  sinceDate?: Date;
  maxResults?: number;
  page?: number;
  sortBy?: 'publication_date' | 'cited_by_count' | 'relevance';
  sources?: string[];
  // Allow arbitrary strings for direct API parameter mapping (e.g. 'related_to', 'topics.id')
  [key: string]: any;
}

export async function advancedSearch(params: OpenAlexSearchParams): Promise<OpenAlexPaper[]> {
  const {
    keywords,
    author,
    publicationYear,
    sinceDate,
    maxResults = 50,
    page = 1,
    sortBy = 'relevance',
    sources,
    ...otherParams
  } = params;

  // Build standard filters
  const filters: string[] = [];

  if (author) filters.push(`authorships.author.display_name.search:${encodeURIComponent(author)}`);
  if (publicationYear) filters.push(`publication_year:${publicationYear}`);
  if (sinceDate) {
    const dateStr = sinceDate.toISOString().split('T')[0];
    filters.push(`from_publication_date:${dateStr}`);
  }
  if (sources && sources.length > 0) {
    // OpenAlex source filtering
  }

  // Handle "otherParams" which might be direct filters like topics.id, related_to, etc.
  // or direct API params. 
  // For simplicity in this codebase, we will treat unknown keys i "otherParams" 
  // as things that should be added to the URL parameters directly OR as filters if they match filter patterns.
  // But wait, the previous implementation built the URL differently.

  // Let's look at how we construct the URL.
  // We want to construct a 'filter' query param that combines everything.

  // Extract explicit filters from otherParams if they are meant to be filters
  // OpenAlex filters are passed as a single comma-separated string in the 'filter' param.

  const explicitFilters: Record<string, string> = { ...otherParams };

  // Special keys that are NOT filters but top-level params (like 'search', 'sort', 'page', 'per_page')
  // We already handle page, per_page (via maxResults). 
  // 'keywords' maps to 'search'.

  // Let's identify which of otherParams are actual filters vs top-level.
  // related_to is a filter? No, related_to is actually a filter: filter=related_to:W123
  // topics.id is a filter.
  // from_publication_date is a filter.

  Object.entries(explicitFilters).forEach(([key, value]) => {
    // If the key is likely a filter (contains dot, or is a known filter key)
    // For safety, let's assume anything passed here that isn't a top-level param is a filter
    filters.push(`${key}:${value}`);
  });

  const urlParams: Record<string, string | number | boolean> = {
    page,
  };

  if (keywords) {
    // Use title_and_abstract.search filter — matches the OpenAlex web UI behavior.
    // Combined with sort=relevance_score:desc this applies a relevance threshold.
    filters.push(`title_and_abstract.search:${keywords}`);
  }

  if (sortBy === 'relevance') {
    urlParams.sort = 'relevance_score:desc';
  } else if (sortBy === 'publication_date') {
    urlParams.sort = 'publication_date:desc';
  } else if (sortBy === 'cited_by_count') {
    urlParams.sort = 'cited_by_count:desc';
  } else {
    urlParams.sort = sortBy;
  }

  if (filters.length > 0) {
    urlParams.filter = filters.join(',');
  }

  try {
    const url = buildOpenAlexUrl('/works', urlParams);

    // Log only if it's a "special" search to avoid noise
    if (keywords || author || filters.length > 0) {
      console.log(`[OpenAlex] Search: ${JSON.stringify(params)}`);
    }

    const response = await fetchWithRetry(url);

    if (!response.ok) {
      // If 404, it might just be empty for related_to if ID is bad
      if (response.status === 404) return [];
      throw new Error(`OpenAlex API error: ${response.status}`);
    }

    const data = await response.json();
    const papers = data.results || [];

    // Attach total count as a non-enumerable property so callers can access it
    // without changing the return type (still OpenAlexPaper[])
    Object.defineProperty(papers, '_totalCount', {
      value: data.meta?.count || 0,
      enumerable: false,
    });

    return papers;
  } catch (error) {
    console.error('[OpenAlex] Error in advancedSearch:', error);
    return [];
  }
}

/** Extract the total result count from an advancedSearch result */
export function getTotalCount(papers: OpenAlexPaper[]): number {
  return (papers as any)._totalCount || 0;
}

/**
 * Fields to strip from OpenAlex data before storing in works.openalex_data.
 * These are either never read at runtime, already in dedicated columns,
 * or extracted to normalized tables via RPC functions.
 */
const OPENALEX_FIELDS_TO_STRIP = [
  // Phase 1: Never used or extracted to normalized tables
  'abstract_inverted_index',
  'counts_by_year',
  'mesh',
  'sustainable_development_goals',
  'fwci',
  'citation_normalized_percentile',
  'corresponding_author_ids',
  'corresponding_institution_ids',
  'countries_distinct_count',
  'institutions_distinct_count',
  'is_paratext',
  'is_xpac',
  'type_crossref',
  'indexed_in',
  'has_content',
  'updated_date',
  'created_date',
  'funders',
  'awards',
  'keywords',
  'locations_count',
  'referenced_works_count',
  'primary_topic',
  // Phase 2: Duplicated in dedicated works columns
  'id',
  'doi',
  'title',
  'display_name',
  'abstract',
  'publication_date',
  'publication_year',
  'type',
  'language',
  'cited_by_count',
  'is_retracted',
  'open_access',
  // Phase 2: Not used by any read path
  'cited_by_percentile_year',
  'content_urls',
  'has_fulltext',
  'apc_list',
  'apc_paid',
  'institutions',
] as const;

/**
 * Strip unnecessary fields from an OpenAlex paper object before storing
 * in works.openalex_data. Pass the FULL object to RPC extraction functions
 * before calling this.
 */
export function stripOpenAlexData<T extends Record<string, any>>(paper: T): Partial<T> {
  const stripped = { ...paper };
  for (const field of OPENALEX_FIELDS_TO_STRIP) {
    delete (stripped as any)[field];
  }
  return stripped;
}


