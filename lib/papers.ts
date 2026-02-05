import * as openalex from './openalex';

/**
 * Paper API - Unified interface for academic paper discovery
 * Powered by OpenAlex for broad coverage and scalability
 *
 * This module provides a unified interface for fetching academic papers
 * from multiple sources using OpenAlex as the backend. OpenAlex provides:
 * - No authentication required
 * - Rich metadata including citations, venues, and topics
 */

export interface DBPaper extends openalex.OpenAlexPaper {
  abstract: string;
}

/**
 * Reconstruct abstract from inverted index
 */
function reconstructAbstractFromInvertedIndex(invertedIndex: any): string {
  if (!invertedIndex || typeof invertedIndex !== 'object') return '';

  // Create an array to hold words at their positions
  const abstractArray: string[] = [];

  // Iterate over each word in the index
  for (const word in invertedIndex) {
    const positions = invertedIndex[word];
    if (!Array.isArray(positions)) continue;
    positions.forEach((pos: number) => {
      abstractArray[pos] = word;
    });
  }

  // Join the array into a string, filtering out any sparse undefined entries
  return abstractArray.filter(Boolean).join(' ');
}

/**
 * Convert OpenAlex paper to Paper format
 */
export function convertOpenAlexToPaper(paper: openalex.OpenAlexPaper): DBPaper {
  const abstract = reconstructAbstractFromInvertedIndex(paper.abstract_inverted_index);
  return {
    ...paper,
    abstract,
  };
}

/**
 * Transform a raw works table row into a DBPaper object
 * Flattens openalex_data fields to top level for component compatibility
 *
 * The works table stores OpenAlex data in a JSONB field called openalex_data,
 * but components expect fields like authorships, topics at the top level.
 */
export function transformWorkToDBPaper(work: any): DBPaper {
  if (!work) return work;

  const openalexData = work.openalex_data || {};

  // Reconstruct abstract if needed
  const abstract = work.abstract ||
    (openalexData.abstract_inverted_index
      ? reconstructAbstractFromInvertedIndex(openalexData.abstract_inverted_index)
      : '');

  // Start with openalex_data as base, then override with explicit fields
  return {
    // Spread openalex_data first so our explicit fields override it
    ...openalexData,

    // Top-level fields from works table (override openalex_data)
    id: work.id,
    doi: work.doi,
    title: work.title,
    abstract,
    publication_date: work.publication_date,
    publication_year: work.publication_year,
    type: work.type || openalexData.type,
    language: work.language || openalexData.language,
    cited_by_count: work.cited_by_count ?? openalexData.cited_by_count ?? 0,
    is_retracted: work.is_retracted ?? openalexData.is_retracted ?? false,
    is_oa: work.is_oa ?? openalexData.is_oa ?? false,
    oa_status: work.oa_status || openalexData.oa_status,
    pdf_url: work.pdf_url || openalexData.best_oa_location?.pdf_url,

    // Flatten from openalex_data - these are critical for component rendering
    authorships: openalexData.authorships || [],
    topics: openalexData.topics || [],
    concepts: openalexData.concepts || [],
    primary_location: openalexData.primary_location || null,
    best_oa_location: openalexData.best_oa_location || null,
    locations: openalexData.locations || [],
    referenced_works: openalexData.referenced_works || [],
    related_works: openalexData.related_works || [],

    // Additional OpenAlex fields that components may use
    display_name: openalexData.display_name || work.title,
    ids: openalexData.ids || {},
    biblio: openalexData.biblio || {},
    open_access: openalexData.open_access || {},
  } as DBPaper;
}

/**
 * Fetch papers from OpenAlex by category with pagination support
 * Note: OpenAlex doesn't have category filtering like arXiv, so we search by keywords
 */
export async function fetchRecentByCategoriesPaginated(
  categories: string[],
  maxResults = 20,
  start = 0
): Promise<DBPaper[]> {
  // For backward compatibility, we'll search by category keywords
  // Maps arXiv categories to OpenAlex search terms
  const categoryKeywords = categories
    .filter(Boolean)
    .join(' OR ');

  if (!categoryKeywords) {
    return [];
  }

  try {
    const papers = await openalex.advancedSearch({
      keywords: categoryKeywords,
      maxResults: Math.min(maxResults + start, 25),
      page: Math.floor(start / 25) + 1,
      sortBy: 'publication_date',
    });

    return papers
      .slice(start % 25, (start % 25) + maxResults)
      .map(convertOpenAlexToPaper);
  } catch (error) {
    console.error('[OpenAlex] Error fetching papers by categories:', error);
    return [];
  }
}

/**
 * Fetch papers from OpenAlex by mapping arXiv categories to keywords
 * Legacy compatibility layer. Prefer using discovery.ts for native topic search.
 */
export async function fetchPapersByArxivCategoryKeywords(
  categories: string[],
  maxResults = 100
): Promise<DBPaper[]> {
  const categoryKeywords = categories
    .filter(Boolean)
    .join(' OR ');

  if (!categoryKeywords) {
    return [];
  }

  try {
    const papers = await openalex.advancedSearch({
      keywords: categoryKeywords,
      maxResults,
      sortBy: 'publication_date',
    });

    console.log(`[OpenAlex] Fetched ${papers.length} papers for categories ${categories.join(',')}`);
    return papers.map(convertOpenAlexToPaper);
  } catch (error) {
    console.error('[OpenAlex] Error fetching papers:', error);
    return [];
  }
}

/**
 * Fetch a single paper by ID from OpenAlex
 */
export async function fetchById(id: string): Promise<DBPaper | null> {
  try {
    // Try to fetch by ID
    const paper = await openalex.fetchById(id);
    if (paper) {
      return convertOpenAlexToPaper(paper);
    }

    return null;
  } catch (error) {
    console.error(`[OpenAlex] Error fetching paper ${id}:`, error);
    return null;
  }
}

/**
 * Fetch a single paper by arXiv ID from OpenAlex
 */
export async function fetchByArxivId(arxivId: string): Promise<DBPaper | null> {
  try {
    const paper = await openalex.fetchByArxivId(arxivId);
    if (paper) {
      return convertOpenAlexToPaper(paper);
    }

    return null;
  } catch (error) {
    console.error(`Error fetching paper by arXiv ID ${arxivId}:`, error);
    return null;
  }
}

/**
 * Fetch multiple papers by IDs (batch fetch)
 */
export async function fetchByIds(ids: string[]): Promise<DBPaper[]> {
  const normalizedIds = ids
    .filter((id): id is string => id !== null);

  if (normalizedIds.length === 0) return [];

  try {
    const papers: DBPaper[] = [];

    for (const id of normalizedIds) {
      const paper = await fetchById(id);
      if (paper) {
        papers.push(paper);
      }
    }

    return papers;
  } catch (error) {
    console.error('[OpenAlex] Error fetching papers:', error);
    return [];
  }
}

/**
 * Search arXiv by keyword query
 * Now powered by OpenAlex search
 */
export async function searchByKeyword(
  query: string,
  categories?: string[],
  maxResults = 50,
  start = 0,
  sinceDate?: Date,
  sortBy: 'relevance' | 'lastUpdatedDate' | 'submittedDate' | 'citations' = 'relevance',
  sources?: string[]
): Promise<DBPaper[]> {
  const sanitizedQuery = query
    .replace(/["'""`´''""]/g, '')
    .trim();

  if (!sanitizedQuery) {
    console.log('[OpenAlex] Query empty after sanitization, skipping search');
    return [];
  }

  try {
    let searchQuery = sanitizedQuery;

    // Add category filters if provided
    if (categories && categories.length > 0) {
      const categoryKeywords = categories
        .filter(Boolean)
        .join(' OR ');
      if (categoryKeywords) {
        searchQuery = `(${sanitizedQuery}) AND (${categoryKeywords})`;
      }
    }

    // Map arXiv sort param to OpenAlex sort param
    let oaSortBy = 'relevance';

    if (sortBy === 'submittedDate' || sortBy === 'lastUpdatedDate') {
      oaSortBy = 'publication_date';
    } else if (sortBy === 'citations') {
      oaSortBy = 'cited_by_count';
    }

    const papers = await openalex.advancedSearch({
      keywords: searchQuery,
      maxResults: Math.min(maxResults + start, 25),
      page: Math.floor(start / 25) + 1,
      sortBy: oaSortBy as any,
      sinceDate,
      sources,
    });

    const totalCount = openalex.getTotalCount(papers);
    const result = papers
      .slice(start % 25, (start % 25) + maxResults)
      .map(convertOpenAlexToPaper);

    // Preserve total count on the result array
    Object.defineProperty(result, '_totalCount', {
      value: totalCount,
      enumerable: false,
    });

    console.log(`[OpenAlex] Keyword search "${query}" found ${result.length} papers (total: ${totalCount})`);
    return result;
  } catch (error) {
    console.error(`[OpenAlex] Error searching for "${query}":`, error);
    return [];
  }
}

/**
 * Search arXiv by author name
 */
export async function searchByAuthor(
  authorName: string,
  maxResults = 50,
  start = 0
): Promise<DBPaper[]> {
  try {
    const papers = await openalex.searchByAuthor(
      authorName,
      Math.min(maxResults + start, 25),
      Math.floor(start / 25) + 1
    );

    const result = papers
      .slice(start % 25, (start % 25) + maxResults)
      .map(convertOpenAlexToPaper);

    console.log(`[OpenAlex] Author search "${authorName}" found ${result.length} papers`);
    return result;
  } catch (error) {
    console.error(`[OpenAlex] Error searching for author "${authorName}":`, error);
    return [];
  }
}

/**
 * Advanced search with multiple criteria
 */
export interface SearchParams {
  keywords?: string;
  author?: string;
  categories?: string[];
  sinceDate?: Date;
  maxResults?: number;
  start?: number;
}

export async function advancedSearch(params: SearchParams): Promise<DBPaper[]> {
  const {
    keywords,
    author,
    categories,
    sinceDate,
    maxResults = 50,
    start = 0
  } = params;

  if (!keywords && !author && (!categories || categories.length === 0)) {
    console.warn('No search criteria provided');
    return [];
  }

  try {
    let searchQuery = '';

    if (keywords) {
      searchQuery += keywords;
    }

    if (categories && categories.length > 0) {
      const categoryKeywords = categories
        .filter(Boolean)
        .join(' OR ');
      if (categoryKeywords) {
        searchQuery += searchQuery ? ` AND (${categoryKeywords})` : categoryKeywords;
      }
    }

    const papers = await openalex.advancedSearch({
      keywords: searchQuery || undefined,
      author: author || undefined,
      sinceDate,
      maxResults: Math.min(maxResults + start, 25),
      page: Math.floor(start / 25) + 1,
      sortBy: 'publication_date',
    });

    const result = papers
      .slice(start % 25, (start % 25) + maxResults)
      .map(convertOpenAlexToPaper);

    console.log(`Advanced search found ${result.length} papers`);
    return result;
  } catch (error) {
    console.error('Error in advanced search:', error);
    return [];
  }
}
