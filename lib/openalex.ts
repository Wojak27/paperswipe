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

import { normalizeArxivId } from './ids';
import { normalizePdfUrl } from './url-normalizer';

export interface OpenAlexPaper_deprecated {
  id: string;
  arxiv_id?: string;
  doi?: string;
  title: string;
  abstract: string | null;
  authors: string[];
  categories: string[];
  published_at: string;
  pdf_url: string;
  alternate_pdf_urls: string[];
  abs_url: string;
  code_url?: string;
  cited_by_count: number;
  concepts?: Array<{ name: string; score: number }>;
  topics?: Array<{ name: string; score: number }>;
  venue?: string; // Conference, journal, or preprint server name
  source: 'openalex';
}

export interface OpenAlexPaper {
  id: string;
  doi?: string;
  title?: string;
  display_name?: string;
  publication_year?: number;
  publication_date?: string;
  ids?: {
    openalex?: string;
    doi?: string;
    mag?: string;
    pmid?: string;
    pmcid?: string;
  };
  language?: string;
  primary_location?: {
    is_oa?: boolean;
    landing_page_url?: string;
    pdf_url?: string;
    source?: {
      id: string;
      display_name: string;
      issn_l?: string;
      issn?: string[];
      host_organization?: string;
      type?: string;
    };
    license?: string;
    version?: string;
  };
  locations?: Array<{
    is_oa?: boolean;
    landing_page_url?: string;
    pdf_url?: string;
    source?: {
      id: string;
      display_name: string;
      issn_l?: string;
      issn?: string[];
      host_organization?: string;
      type?: string;
    };
    license?: string;
    version?: string;
  }>;
  best_oa_location?: {
    is_oa?: boolean;
    landing_page_url?: string;
    pdf_url?: string;
    source?: {
      id: string;
      display_name: string;
      issn_l?: string;
      issn?: string[];
      host_organization?: string;
      type?: string;
    };
    license?: string;
    version?: string;
  } | null;
  open_access?: {
    is_oa: boolean;
    oa_status: 'gold' | 'green' | 'bronze' | 'hybrid' | 'closed';
    oa_url?: string;
    any_repository_has_fulltext: boolean;
  };
  authorships?: Array<{
    author_position: 'first' | 'middle' | 'last';
    author: {
      id: string;
      display_name: string;
      orcid?: string;
    };
    institutions: Array<{
      id: string;
      display_name: string;
      ror?: string;
      country_code?: string;
      type?: string;
    }>;
    is_corresponding?: boolean;
    raw_affiliation_string?: string;
  }>;
  cited_by_count?: number;
  biblio?: {
    volume?: string;
    issue?: string;
    first_page?: string;
    last_page?: string;
  };
  is_retracted?: boolean;
  is_paratext?: boolean;
  concepts?: Array<{
    id: string;
    wikidata?: string;
    display_name?: string;
    level: number;
    score: number;
  }>;
  mesh?: Array<{
    descriptor_ui: string;
    descriptor_name: string;
    qualifier_ui: string;
    qualifier_name: string;
    is_major_topic: boolean;
  }>;
  locations_count?: number;
  referenced_works?: string[];
  referenced_works_count?: number;
  related_works?: string[];
  ngrams_url?: string;
  abstract_inverted_index?: Record<string, number[]>;
  cited_by_api_url?: string;
  counts_by_year?: Array<{
    year: number;
    cited_by_count: number;
  }>;
  updated_date?: string;
  created_date?: string;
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
  const url = new URL(`https://api.openalex.org${endpoint}`);

  // Add email for polite pool access if available
  const email = process.env.OPENALEX_EMAIL || 'noreply@paperswipe.co';
  url.searchParams.append('mailto', email);

  // Add per_page parameter for pagination
  // We process papers sequentially to respect CORE rate limits, so we can fetch
  // a reasonable batch size. Using 50 provides good UX while staying under limits.
  if (!url.searchParams.has('per_page')) {
    url.searchParams.append('per_page', '50');
  }

  // Add all custom parameters
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      url.searchParams.append(key, String(value));
    }
  });

  return url.toString();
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
 * Reconstruct abstract from inverted index
 */
function reconstructAbstractFromInvertedIndex(invertedIndex: any): string {
  // Create an array to hold words at their positions
  const abstractArray: string[] = [];

  // Iterate over each word in the index
  for (const word in invertedIndex) {
    const positions = invertedIndex[word];
    positions.forEach((pos: number) => {
      abstractArray[pos] = word;
    });
  }

  // Join the array into a string
  return abstractArray.join(' ');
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
function extractCategories(work: any): string[] {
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
 * Convert OpenAlex Work object to our standardized paper format
 */
async function parseOpenAlexWork(work: any): Promise<OpenAlexPaper_deprecated | null> {
  try {

    // Extract ID - OpenAlex uses W followed by numbers
    // Work ID can be full URL "https://openalex.org/W123" or just "W123"
    let openalexId = work.id;
    if (openalexId && openalexId.includes('/works/')) {
      openalexId = openalexId.split('/works/')[1];
    } else if (openalexId && openalexId.startsWith('https://openalex.org/')) {
      openalexId = openalexId.replace('https://openalex.org/', '');
    }

    if (!openalexId) {
      console.warn('[OpenAlex] Skipping work with missing ID:', work.id);
      return null; // Must have an ID
    }

    // STRICT FILTER REMOVED: User requested to keep these papers and show publisher link
    // if (work.open_access && work.open_access.any_repository_has_fulltext === false) {
    //   return null;
    // }

    // Try to get arXiv ID if available
    const arxivId = work.ids?.arxiv || (work.ids?.doi ? undefined : undefined);

    // Extract title
    let title = work.title || '';
    if (!title) return null;

    // Clean title: Title Case if all caps, strip HTML
    title = cleanText(title, true);

    // Extract abstract - OpenAlex provides abstract_inverted_index which we need to reconstruct
    let abstract = '';
    if (work.abstract_inverted_index) {
      abstract = reconstructAbstractFromInvertedIndex(work.abstract_inverted_index);
      // Clean abstract: Sentence case if mixed, strip HTML
      abstract = cleanText(abstract, false);
    }

    // Extract authors from authorships array
    const authors: string[] = [];
    if (work.authorships && Array.isArray(work.authorships)) {
      for (const authorship of work.authorships.slice(0, 100)) {
        if (authorship.author?.display_name) {
          authors.push(authorship.author.display_name);
        }
      }
    }

    // Extract and map topics to arXiv-like categories
    const categories = extractCategories(work);

    // Get publication date
    const published_at = work.publication_date || work.created_date || new Date().toISOString();

    // Build URLs
    let pdf_url = normalizePdfUrl(getPdfUrl(work));
    let alternate_pdf_urls = getAlternatePdfUrls(work).map(normalizePdfUrl);
    const abs_url = getAbstractUrl(work, openalexId);

    // Unpaywall enrichment REMOVED as requested.

    // Extract citation count
    const cited_by_count = work.cited_by_count || 0;

    // Extract concepts
    const concepts = (work.concepts || [])
      .slice(0, 10)
      .map((c: any) => ({ name: c.display_name, score: c.score }));

    // Extract topics
    const topics = (work.topics || [])
      .slice(0, 3)
      .map((t: any) => ({ name: t.display_name, score: t.score }));

    // Extract venue (conference or journal name)
    let venue: string | undefined;
    if (work.primary_location?.source?.display_name) {
      venue = work.primary_location.source.display_name;
    } else if (work.host_venue?.display_name) {
      venue = work.host_venue.display_name;
    }


    // FALLBACK: If no PDF URL, use DOI or landing page so we don't drop the paper.
    // The frontend will try to load this, fail (because it's HTML), and show "Read on Publisher".
    if (!pdf_url) {
      if (work.doi) {
        pdf_url = `https://doi.org/${work.doi.replace('https://doi.org/', '')}`;
      } else if (openalexId) {
        // Last resort: OpenAlex URL
        pdf_url = `https://openalex.org/W${openalexId}`;
      } else {
        // Only drop if we have absolutely no link
        return null;
      }
    }

    const result: OpenAlexPaper_deprecated = {
      id: openalexId,
      arxiv_id: arxivId,
      doi: work.doi,
      title,
      abstract: abstract || null,
      authors,
      categories,
      published_at,
      pdf_url,
      alternate_pdf_urls,
      abs_url,
      code_url: work.code_repository_urls?.[0],
      cited_by_count,
      concepts,
      topics,
      venue,
      source: 'openalex' as const,
    };

    return result;
  } catch (error) {
    console.error('Error parsing OpenAlex work:', error);
    return null;
  }
}

/**
 * Parse OpenAlex works array - uses parallel processing for speed
 * Unpaywall has no rate limiting issues, so we can process all papers concurrently
 */
async function parseWorks(works: any[]): Promise<OpenAlexPaper_deprecated[]> {
  console.log('[OpenAlex] Using parallel processing for fast paper parsing');

  // Parallel processing for speed - Unpaywall has generous 100k/day limit
  const parsedPapers = await Promise.all(
    works.map((work: any) => parseOpenAlexWork(work))
  );

  return parsedPapers.filter((p): p is OpenAlexPaper_deprecated => p !== null);
}

/**
 * Search OpenAlex papers by keyword
 */
export async function searchByKeyword(
  query: string,
  maxResults = 50,
  page = 1
): Promise<OpenAlexPaper_deprecated[]> {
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
      per_page: Math.min(maxResults, 200),
      page,
    });

    console.log(`[OpenAlex] Searching for: "${sanitizedQuery}"`);
    const response = await fetchWithRetry(url);

    if (!response.ok) {
      throw new Error(`OpenAlex API error: ${response.status}`);
    }

    const data = await response.json();
    const papers = await parseWorks(data.results || []);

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
  maxResults = 50,
  page = 1
): Promise<OpenAlexPaper_deprecated[]> {
  if (!authorName?.trim()) {
    return [];
  }

  try {
    const url = buildOpenAlexUrl('/works', {
      'filter': `authorships.author.display_name.search:${encodeURIComponent(authorName)}`,
      per_page: Math.min(maxResults, 200),
      page,
    });

    const response = await fetchWithRetry(url);

    if (!response.ok) {
      throw new Error(`OpenAlex API error: ${response.status}`);
    }

    const data = await response.json();
    const papers = await parseWorks(data.results || []);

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
  maxResults = 100,
  page = 1
): Promise<OpenAlexPaper_deprecated[]> {
  try {
    const url = buildOpenAlexUrl('/works', {
      'filter': `publication_year:${year}`,
      sort: 'cited_by_count:desc',
      per_page: Math.min(maxResults, 200),
      page,
    });

    const response = await fetchWithRetry(url);

    if (!response.ok) {
      throw new Error(`OpenAlex API error: ${response.status}`);
    }

    const data = await response.json();
    const papers = await parseWorks(data.results || []);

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
  maxResults = 100
): Promise<OpenAlexPaper_deprecated[]> {
  try {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - daysBack);
    const startDateStr = startDate.toISOString().split('T')[0];

    const url = buildOpenAlexUrl('/works', {
      'filter': `publication_date:>${startDateStr}`,
      sort: 'publication_date:desc',
      per_page: Math.min(maxResults, 200),
    });

    const response = await fetchWithRetry(url);

    if (!response.ok) {
      throw new Error(`OpenAlex API error: ${response.status}`);
    }

    const data = await response.json();
    const papers = await parseWorks(data.results || []);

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
export async function fetchById(workId: string): Promise<OpenAlexPaper_deprecated | null> {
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
    return await parseOpenAlexWork(work);
  } catch (error) {
    console.error(`[OpenAlex] Error fetching work ${workId}:`, error);
    return null;
  }
}

/**
 * Fetch papers by DOI
 */
export async function fetchByDoi(doi: string): Promise<OpenAlexPaper_deprecated | null> {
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
      return await parseOpenAlexWork(data.results[0]);
    }

    return null;
  } catch (error) {
    console.error(`[OpenAlex] Error fetching paper by DOI ${doi}:`, error);
    return null;
  }
}

/**
 * Fetch papers by arXiv ID
 */
export async function fetchByArxivId(arxivId: string): Promise<OpenAlexPaper_deprecated | null> {
  if (!arxivId?.trim()) return null;

  try {
    const cleanArxivId = normalizeArxivId(arxivId);
    if (!cleanArxivId) return null;

    const url = buildOpenAlexUrl('/works', {
      search: cleanArxivId,
      per_page: 5, // Fetch a few to ensure we find the exact match
    });

    const response = await fetchWithRetry(url);

    if (!response.ok) {
      throw new Error(`OpenAlex API error: ${response.status}`);
    }

    const data = await response.json();
    if (data.results?.length > 0) {
      // Find exact match
      const exactMatch = data.results.find((w: any) =>
        normalizeArxivId(w.ids?.arxiv || '') === cleanArxivId ||
        (w.ids?.arxiv && w.ids.arxiv.includes(cleanArxivId))
      );

      if (exactMatch) {
        return await parseOpenAlexWork(exactMatch);
      }
      // If no exact match, return first result? No, better strict for fetchById.
      // But search might be fuzzy.
      // If we can't match ID, fallback to first result as "best guess" or return null?
      // Given search uniqueness of ID, first result is likely it.
      return await parseOpenAlexWork(data.results[0]);
    }

    return null;
  } catch (error) {
    console.error(`[OpenAlex] Error fetching paper by arXiv ID ${arxivId}:`, error);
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

export async function advancedSearch(params: OpenAlexSearchParams): Promise<OpenAlexPaper_deprecated[]> {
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
    per_page: Math.min(maxResults, 200),
    page,
  };

  if (keywords) {
    urlParams.search = keywords;
  }

  if (sortBy !== 'relevance') {
    if (sortBy === 'publication_date') urlParams.sort = 'publication_date:desc';
    else if (sortBy === 'cited_by_count') urlParams.sort = 'cited_by_count:desc';
    else urlParams.sort = sortBy;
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
    const papers = await parseWorks(data.results || []);

    return papers;
  } catch (error) {
    console.error('[OpenAlex] Error in advancedSearch:', error);
    return [];
  }
}


