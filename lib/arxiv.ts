import { normalizeArxivId, buildArxivUrls } from './ids';

export interface ArxivPaper {
  id: string;
  version: number;
  title: string;
  abstract: string;
  authors: string[];
  categories: string[];
  published_at: string;
  pdf_url: string;
  abs_url: string;
  code_url?: string;
}

/**
 * Rate limiter for arXiv API
 * arXiv allows max 3 requests per second
 */
class ArxivRateLimiter {
  private lastRequestTime = 0;
  private minInterval = 350; // ~3 requests per second (slightly conservative)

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

const rateLimiter = new ArxivRateLimiter();

/**
 * Fetch with retry logic for transient failures
 */
async function fetchWithRetry(
  url: string,
  options: RequestInit,
  maxRetries = 3
): Promise<Response> {
  let lastError: Error | null = null;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      await rateLimiter.throttle();
      const response = await fetch(url, options);

      // Retry on 5xx errors
      if (response.status >= 500 && attempt < maxRetries - 1) {
        console.warn(`arXiv API returned ${response.status}, retrying... (attempt ${attempt + 1}/${maxRetries})`);
        await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1))); // Exponential backoff
        continue;
      }

      return response;
    } catch (error) {
      lastError = error as Error;
      if (attempt < maxRetries - 1) {
        console.warn(`arXiv API request failed, retrying... (attempt ${attempt + 1}/${maxRetries})`, error);
        await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1)));
        continue;
      }
    }
  }

  throw lastError || new Error('Failed to fetch from arXiv API');
}

/**
 * Fetch papers from arXiv API by category
 */
export async function fetchRecentByCategories(
  categories: string[],
  maxResults = 100,
  daysBack = 14
): Promise<ArxivPaper[]> {
  const pastDate = new Date();
  pastDate.setDate(pastDate.getDate() - daysBack);
  const dateFilter = pastDate.toISOString().split('T')[0].replace(/-/g, '');

  // Build search query for categories
  const catQuery = categories.map(cat => `cat:${cat}`).join(' OR ');
  const searchQuery = `search_query=${encodeURIComponent(catQuery)}&sortBy=submittedDate&sortOrder=descending&max_results=${maxResults}`;

  const url = `https://export.arxiv.org/api/query?${searchQuery}`;

  try {
    const response = await fetchWithRetry(url, {
      next: { revalidate: 300 }, // Cache for 5 minutes
    });

    if (!response.ok) {
      throw new Error(`arXiv API error: ${response.status}`);
    }

    const xmlText = await response.text();
    return parseArxivXML(xmlText);
  } catch (error) {
    console.error('Error fetching from arXiv:', error);
    return [];
  }
}

/**
 * Fetch a single paper by ID from arXiv API
 */
export async function fetchById(arxivId: string): Promise<ArxivPaper | null> {
  const normalizedId = normalizeArxivId(arxivId);
  if (!normalizedId) return null;

  const url = `https://export.arxiv.org/api/query?id_list=${normalizedId}`;

  try {
    const response = await fetchWithRetry(url, {
      next: { revalidate: 3600 }, // Cache for 1 hour
    });

    if (!response.ok) {
      throw new Error(`arXiv API error: ${response.status}`);
    }

    const xmlText = await response.text();
    const papers = parseArxivXML(xmlText);
    return papers.length > 0 ? papers[0] : null;
  } catch (error) {
    console.error(`Error fetching arXiv paper ${arxivId}:`, error);
    return null;
  }
}

/**
 * Fetch multiple papers by IDs (batch fetch)
 */
export async function fetchByIds(arxivIds: string[]): Promise<ArxivPaper[]> {
  const normalizedIds = arxivIds
    .map(normalizeArxivId)
    .filter((id): id is string => id !== null);

  if (normalizedIds.length === 0) return [];

  const idList = normalizedIds.join(',');
  const url = `https://export.arxiv.org/api/query?id_list=${idList}`;

  try {
    const response = await fetchWithRetry(url, {
      next: { revalidate: 600 }, // Cache for 10 minutes
    });

    if (!response.ok) {
      throw new Error(`arXiv API error: ${response.status}`);
    }

    const xmlText = await response.text();
    return parseArxivXML(xmlText);
  } catch (error) {
    console.error('Error fetching arXiv papers:', error);
    return [];
  }
}

/**
 * Parse arXiv API XML response
 */
function parseArxivXML(xmlText: string): ArxivPaper[] {
  const papers: ArxivPaper[] = [];

  // Simple XML parsing without external dependencies
  const entryMatches = xmlText.matchAll(/<entry>([\s\S]*?)<\/entry>/g);

  for (const match of entryMatches) {
    const entryXML = match[1];

    try {
      // Extract ID and version
      const idMatch = entryXML.match(/<id>http:\/\/arxiv\.org\/abs\/([0-9.]+)(v(\d+))?<\/id>/);
      if (!idMatch) continue;

      const baseId = idMatch[1];
      const version = idMatch[3] ? parseInt(idMatch[3], 10) : 1;

      // Extract title
      const titleMatch = entryXML.match(/<title>([\s\S]*?)<\/title>/);
      const title = titleMatch ? cleanText(titleMatch[1]) : '';

      // Extract abstract
      const summaryMatch = entryXML.match(/<summary>([\s\S]*?)<\/summary>/);
      const abstract = summaryMatch ? cleanText(summaryMatch[1]) : '';

      // Extract authors
      const authorMatches = entryXML.matchAll(/<author>[\s\S]*?<name>(.*?)<\/name>[\s\S]*?<\/author>/g);
      const authors = Array.from(authorMatches, m => cleanText(m[1]));

      // Extract categories
      const categoryMatches = entryXML.matchAll(/<category term="(.*?)"\/>/g);
      const categories = Array.from(categoryMatches, m => m[1]);

      // Extract published date
      const publishedMatch = entryXML.match(/<published>(.*?)<\/published>/);
      const published_at = publishedMatch ? publishedMatch[1] : new Date().toISOString();

      // Build URLs
      const urls = buildArxivUrls(baseId, version);

      papers.push({
        id: baseId,
        version,
        title,
        abstract,
        authors,
        categories,
        published_at,
        pdf_url: urls.pdf,
        abs_url: urls.abs,
      });
    } catch (error) {
      console.error('Error parsing entry:', error);
      continue;
    }
  }

  return papers;
}

/**
 * Clean XML text content
 */
function cleanText(text: string): string {
  return text
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Common arXiv categories
 */
export const ARXIV_CATEGORIES = [
  { id: 'cs.AI', name: 'Artificial Intelligence' },
  { id: 'cs.LG', name: 'Machine Learning' },
  { id: 'cs.CL', name: 'Computation and Language' },
  { id: 'cs.CV', name: 'Computer Vision' },
  { id: 'cs.NE', name: 'Neural & Evolutionary Computing' },
  { id: 'cs.RO', name: 'Robotics' },
  { id: 'cs.CR', name: 'Cryptography & Security' },
  { id: 'cs.DB', name: 'Databases' },
  { id: 'cs.DS', name: 'Data Structures & Algorithms' },
  { id: 'cs.HC', name: 'Human-Computer Interaction' },
  { id: 'stat.ML', name: 'Machine Learning (Statistics)' },
  { id: 'math.OC', name: 'Optimization & Control' },
  { id: 'q-bio.QM', name: 'Quantitative Methods' },
] as const;
