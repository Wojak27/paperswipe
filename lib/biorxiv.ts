/**
 * BioRxiv and MedRxiv API Integration
 * Fetches preprint papers from bioRxiv and medRxiv repositories
 * Supports incremental fetching with cursor-based pagination
 */

interface BiorxivPaper {
  doi: string; // Full DOI
  title: string;
  authors: string; // Comma-separated
  author_corresponding: string;
  author_corresponding_institution: string;
  date: string; // YYYY-MM-DD
  version: string;
  type: string; // "new results" or "PUBLISHAHEAD"
  license: string;
  category: string;
  jatsxml: string;
  abstract: string;
  published: string; // "NA" or journal DOI
  server: string; // "biorxiv" or "medrxiv"
}

interface FetchedPaper {
  id: string;
  title: string;
  authors: string[];
  abstract: string;
  published_date: string;
  updated_date: string;
  doi: string;
  url: string;
  source: 'biorxiv' | 'medrxiv';
  venue: string;
  categories: string[];
  external_ids: {
    DOI: string;
  };
}

export const biorxivConfig = {
  biorxiv: {
    api_base: 'https://api.biorxiv.org',
    web_base: 'https://www.biorxiv.org',
    name: 'bioRxiv',
    source: 'biorxiv' as const,
  },
  medrxiv: {
    api_base: 'https://api.medrxiv.org',
    web_base: 'https://www.medrxiv.org',
    name: 'medRxiv',
    source: 'medrxiv' as const,
  },
};

export type BiorxivSource = 'biorxiv' | 'medrxiv';

/**
 * Fetch recent papers from bioRxiv or medRxiv
 * @param source - 'biorxiv' or 'medrxiv'
 * @param limit - Number of papers to fetch (default: 100)
 * @param interval - Time interval in days (default: 1 for last 1 day)
 * @returns Array of formatted papers
 */
export async function fetchBiorxivPapers(
  source: BiorxivSource = 'biorxiv',
  limit: number = 100,
  interval: number = 1
): Promise<FetchedPaper[]> {
  try {
    const config = biorxivConfig[source];

    // API endpoint for papers from the last N days
    // Format: https://api.biorxiv.org/details/biorxiv/YYYY-MM-DD/YYYY-MM-DD/{cursor}/json
    const cursor = 0; // Start from beginning

    // Calculate date range
    const endDate = new Date();
    const startDate = new Date(endDate);
    startDate.setDate(startDate.getDate() - interval);

    // Format dates as YYYY-MM-DD
    const formatDate = (date: Date) => date.toISOString().split('T')[0];
    const startDateStr = formatDate(startDate);
    const endDateStr = formatDate(endDate);

    const url = `${config.api_base}/details/${source}/${startDateStr}/${endDateStr}/${cursor}/json`;

    console.log(`[${config.name}] Fetching papers from: ${url}`);

    // Retry logic with exponential backoff
    let response;
    let lastError: Error | null = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        response = await fetch(url, {
          method: 'GET',
          headers: {
            'Accept': 'application/json',
            'User-Agent': 'PaperSwipe/1.0 (Academic Paper Aggregator)',
            'Accept-Encoding': 'gzip, deflate',
          },
        });

        if (response.ok) {
          break;
        }

        // Retry on 429 (rate limit) or 503 (service unavailable)
        if (response.status === 429 || response.status === 503) {
          const delay = Math.pow(2, attempt) * 1000; // 1s, 2s, 4s
          console.log(`[${config.name}] Rate limited or unavailable. Retrying in ${delay}ms...`);
          await new Promise(resolve => setTimeout(resolve, delay));
          continue;
        }

        // For other errors, throw immediately
        throw new Error(
          `${config.name} API error: ${response.status} ${response.statusText}`
        );
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
        if (attempt < 2) {
          const delay = Math.pow(2, attempt) * 1000;
          console.log(`[${config.name}] Fetch attempt ${attempt + 1} failed, retrying in ${delay}ms...`);
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }
    }

    if (!response || !response.ok) {
      throw lastError || new Error(`${config.name} API request failed after retries`);
    }

    const data = await response.json();

    // Parse the response
    const papers: FetchedPaper[] = [];

    if (data.collection && Array.isArray(data.collection)) {
      for (const paper of data.collection) {
        try {
          const formatted = formatBiorxivPaper(paper, source);
          if (formatted) {
            papers.push(formatted);
          }
        } catch (err) {
          console.error(`[${config.name}] Error formatting paper:`, err);
          // Continue processing other papers
        }
      }
    }

    console.log(`[${config.name}] Successfully fetched ${papers.length} papers`);
    return papers;
  } catch (error: any) {
    console.error(`[${source}] Error fetching papers:`, error);
    throw error;
  }
}

/**
 * Map bioRxiv/medRxiv categories to arXiv-style categories for compatibility
 * This ensures papers from these sources are discoverable via category filters
 * Note: Always include cs.LG or cs.AI to match default feed categories
 */
function mapBiorxivCategoryToArxiv(biorxivCategory: string, source: BiorxivSource): string[] {
  const categoryLower = (biorxivCategory || '').toLowerCase();

  // Map bioRxiv/medRxiv categories to CS and related arXiv categories
  // Always include cs.LG as primary to ensure papers appear in default feed
  const categoryMap: Record<string, string[]> = {
    // BioRxiv biological sciences
    'bioinformatics': ['cs.LG', 'q-bio.GN'],
    'computational biology': ['cs.LG', 'q-bio'],
    'systems biology': ['cs.LG', 'q-bio'],
    'synthetic biology': ['cs.LG', 'q-bio'],
    'molecular biology': ['cs.LG', 'q-bio.BM'],
    'neuroscience': ['cs.AI', 'q-bio.NC'],
    'genomics': ['cs.LG', 'q-bio.GN'],
    'proteomics': ['cs.LG', 'q-bio.BM'],
    'deep learning': ['cs.LG'],
    'machine learning': ['cs.LG'],

    // MedRxiv medical sciences
    'epidemiology': ['cs.LG', 'q-bio.PE'],
    'infectious disease': ['cs.LG', 'q-bio.PE'],
    'oncology': ['cs.LG', 'q-bio'],
    'cardiology': ['cs.LG', 'q-bio'],
    'immunology': ['cs.LG', 'q-bio.OT'],
    'pathology': ['cs.LG', 'q-bio'],
    'pharmacology': ['cs.LG', 'q-bio.BM'],
    'psychiatry': ['cs.AI', 'q-bio.NC'],
    'radiology': ['cs.CV', 'cs.LG', 'q-bio'],
    'surgery': ['cs.LG', 'q-bio'],
    'internal medicine': ['cs.LG', 'q-bio'],
  };

  // Try to find a matching category
  for (const [key, categories] of Object.entries(categoryMap)) {
    if (categoryLower.includes(key)) {
      return categories;
    }
  }

  // Default categories based on source
  // Always include cs.LG as first category so papers appear in default feeds
  if (source === 'medrxiv') {
    return ['cs.LG', 'q-bio.PE', 'q-bio.OT']; // Medical research with ML
  } else {
    return ['cs.LG', 'q-bio.GN']; // Biological research with ML focus
  }
}

/**
 * Format a bioRxiv/medRxiv paper to our standard format
 */
function formatBiorxivPaper(
  paper: BiorxivPaper,
  source: BiorxivSource
): FetchedPaper | null {
  try {
    if (!paper.title || !paper.doi) {
      return null;
    }

    // Extract paper ID from DOI (format: 10.1101/2024.12.01.123456)
    const paperIdMatch = paper.doi.match(/10\.1101\/(\d{4}\.\d{2}\.\d{2}\.?\d+)/);
    const paperId = paperIdMatch ? paperIdMatch[1] : paper.doi;

    // Parse authors string (format: "Author Name, Author Name, ...")
    const authors = paper.authors
      ? paper.authors.split(',').map(a => a.trim()).filter(a => a)
      : [];

    // Full URL to paper
    const config = biorxivConfig[source];
    const fullUrl = `${config.web_base}/content/${paper.doi}v${paper.version}`;

    // Extract date (format: YYYY-MM-DD)
    const publishedDate = paper.date || new Date().toISOString().split('T')[0];

    // Use category as venue if available
    const venue = paper.category || (source === 'medrxiv' ? 'Medical Research' : 'Biological Research');

    // Map bioRxiv/medRxiv categories to arXiv-style categories for compatibility
    const categories = mapBiorxivCategoryToArxiv(paper.category, source);

    return {
      id: paperId,
      title: paper.title.trim(),
      authors,
      abstract: paper.abstract || '', // Official API includes abstracts
      published_date: publishedDate,
      updated_date: publishedDate,
      doi: paper.doi.trim(),
      url: fullUrl,
      source,
      venue,
      categories,
      external_ids: {
        DOI: paper.doi.trim(),
      },
    };
  } catch (error) {
    console.error('[biorxiv] Error formatting paper:', error, paper);
    return null;
  }
}

/**
 * Get papers from both bioRxiv and medRxiv
 */
export async function fetchAllPreprints(
  limit: number = 100,
  interval: number = 1
): Promise<{
  biorxiv: FetchedPaper[];
  medrxiv: FetchedPaper[];
  total: number;
}> {
  try {
    const [biorxivPapers, medrxivPapers] = await Promise.all([
      fetchBiorxivPapers('biorxiv', limit, interval),
      fetchBiorxivPapers('medrxiv', limit, interval),
    ]);

    return {
      biorxiv: biorxivPapers,
      medrxiv: medrxivPapers,
      total: biorxivPapers.length + medrxivPapers.length,
    };
  } catch (error) {
    console.error('[biorxiv] Error fetching all preprints:', error);
    throw error;
  }
}

/**
 * Check if a paper from bioRxiv/medRxiv already exists in database
 */
export function getBiorxivPaperId(doi: string, source: BiorxivSource): string {
  // Use DOI as unique identifier if available
  return `${source}-${doi}`.replace(/[^a-z0-9-]/gi, '-').toLowerCase();
}
