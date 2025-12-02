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
 * Fetch papers from arXiv API by category with pagination support
 */
export async function fetchRecentByCategoriesPaginated(
  categories: string[],
  maxResults = 20,
  start = 0,
  daysBack = 14
): Promise<ArxivPaper[]> {
  // Build simple category query
  const catQuery = categories.map(cat => `cat:${cat}`).join(' OR ');

  // Sort by submittedDate descending to get the latest papers
  const searchQuery = `search_query=${encodeURIComponent(catQuery)}&sortBy=submittedDate&sortOrder=descending&start=${start}&max_results=${maxResults}`;

  const url = `https://export.arxiv.org/api/query?${searchQuery}`;

  try {
    const response = await fetchWithRetry(url, {
      next: { revalidate: 300 }, // Cache for 5 minutes
    });

    if (!response.ok) {
      throw new Error(`arXiv API error: ${response.status}`);
    }

    const xmlText = await response.text();
    const papers = parseArxivXML(xmlText);

    console.log(`[arXiv] Fetched ${papers.length} latest papers for categories ${categories.join(',')}`);

    return papers;
  } catch (error) {
    console.error('Error fetching from arXiv:', error);
    return [];
  }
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
    const papers = parseArxivXML(xmlText);

    // Filter papers by date (arXiv API doesn't support date filtering natively)
    const filteredPapers = papers.filter(paper => {
      const publishedDate = new Date(paper.published_at);
      return publishedDate >= pastDate;
    });

    console.log(`[arXiv] Fetched ${papers.length} papers, ${filteredPapers.length} within last ${daysBack} days`);

    return filteredPapers;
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
export function parseArxivXML(xmlText: string): ArxivPaper[] {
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

      // Extract categories (only the term attribute value)
      const categoryMatches = entryXML.matchAll(/<category term="([^"]+)"/g);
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
 * Search arXiv by keyword query
 * Supports title, abstract, and full-text search
 */
export async function searchByKeyword(
  query: string,
  categories?: string[],
  maxResults = 50,
  start = 0,
  sinceDate?: Date,
  sortBy: 'relevance' | 'submittedDate' = 'relevance'
): Promise<ArxivPaper[]> {
  // Strip quotation marks to prevent arXiv API issues
  // Empty quotes ("") cause the API to return ALL papers (2.9M results)
  // Also strip smart/curly quotes that AI might generate
  const sanitizedQuery = query
    .replace(/["'""`´''""]/g, '')
    .trim();

  // If query becomes empty after sanitization, return empty results
  if (!sanitizedQuery) {
    console.log('[arXiv] Query empty after sanitization, skipping search');
    return [];
  }

  // Build search query
  let searchQuery = `all:${encodeURIComponent(sanitizedQuery)}`;

  // Add category filter if provided
  if (categories && categories.length > 0) {
    const catQuery = categories.map(cat => `cat:${cat}`).join(' OR ');
    searchQuery = `(${searchQuery}) AND (${catQuery})`;
  }

  const url = `https://export.arxiv.org/api/query?search_query=${searchQuery}&sortBy=${sortBy}&sortOrder=descending&start=${start}&max_results=${maxResults}`;

  try {
    const response = await fetchWithRetry(url, {
      next: { revalidate: 300 }, // Cache for 5 minutes
    });

    if (!response.ok) {
      throw new Error(`arXiv API error: ${response.status}`);
    }

    const xmlText = await response.text();
    let papers = parseArxivXML(xmlText);

    // Filter by date if provided
    if (sinceDate) {
      papers = papers.filter(paper => {
        const publishedDate = new Date(paper.published_at);
        return publishedDate >= sinceDate;
      });
    }

    // Log with sanitization info if quotes were stripped
    if (query !== sanitizedQuery) {
      console.log(`[arXiv] Keyword search "${query}" → sanitized to "${sanitizedQuery}" → found ${papers.length} papers`);
    } else {
      console.log(`[arXiv] Keyword search "${query}" found ${papers.length} papers`);
    }

    return papers;
  } catch (error) {
    console.error(`Error searching arXiv for "${query}":`, error);
    return [];
  }
}

/**
 * Search arXiv by author name
 * Searches in author field only
 */
export async function searchByAuthor(
  authorName: string,
  maxResults = 50,
  start = 0,
  sinceDate?: Date
): Promise<ArxivPaper[]> {
  // Build author search query
  const searchQuery = `au:${encodeURIComponent(authorName)}`;
  const url = `https://export.arxiv.org/api/query?search_query=${searchQuery}&sortBy=submittedDate&sortOrder=descending&start=${start}&max_results=${maxResults}`;

  try {
    const response = await fetchWithRetry(url, {
      next: { revalidate: 300 }, // Cache for 5 minutes
    });

    if (!response.ok) {
      throw new Error(`arXiv API error: ${response.status}`);
    }

    const xmlText = await response.text();
    let papers = parseArxivXML(xmlText);

    // Filter by date if provided
    if (sinceDate) {
      papers = papers.filter(paper => {
        const publishedDate = new Date(paper.published_at);
        return publishedDate >= sinceDate;
      });
    }

    console.log(`[arXiv] Author search "${authorName}" found ${papers.length} papers`);

    return papers;
  } catch (error) {
    console.error(`Error searching arXiv for author "${authorName}":`, error);
    return [];
  }
}

/**
 * Search arXiv by multiple criteria (advanced search)
 * Useful for combining keywords, authors, and categories
 */
export interface ArxivSearchParams {
  keywords?: string;
  author?: string;
  categories?: string[];
  sinceDate?: Date;
  maxResults?: number;
  start?: number;
}

export async function advancedSearch(params: ArxivSearchParams): Promise<ArxivPaper[]> {
  const {
    keywords,
    author,
    categories,
    sinceDate,
    maxResults = 50,
    start = 0
  } = params;

  // Build complex search query
  const queryParts: string[] = [];

  if (keywords) {
    queryParts.push(`all:${encodeURIComponent(keywords)}`);
  }

  if (author) {
    queryParts.push(`au:${encodeURIComponent(author)}`);
  }

  if (categories && categories.length > 0) {
    const catQuery = categories.map(cat => `cat:${cat}`).join(' OR ');
    queryParts.push(`(${catQuery})`);
  }

  if (queryParts.length === 0) {
    console.warn('[arXiv] No search criteria provided');
    return [];
  }

  const searchQuery = queryParts.join(' AND ');
  const url = `https://export.arxiv.org/api/query?search_query=${searchQuery}&sortBy=submittedDate&sortOrder=descending&start=${start}&max_results=${maxResults}`;

  try {
    const response = await fetchWithRetry(url, {
      next: { revalidate: 300 }, // Cache for 5 minutes
    });

    if (!response.ok) {
      throw new Error(`arXiv API error: ${response.status}`);
    }

    const xmlText = await response.text();
    let papers = parseArxivXML(xmlText);

    // Filter by date if provided
    if (sinceDate) {
      papers = papers.filter(paper => {
        const publishedDate = new Date(paper.published_at);
        return publishedDate >= sinceDate;
      });
    }

    console.log(`[arXiv] Advanced search found ${papers.length} papers`);

    return papers;
  } catch (error) {
    console.error('[arXiv] Error in advanced search:', error);
    return [];
  }
}

/**
 * Complete arXiv categories organized by discipline
 */
export const ARXIV_CATEGORIES = [
  // Computer Science
  { id: 'cs.AI', name: 'Artificial Intelligence' },
  { id: 'cs.AR', name: 'Hardware Architecture' },
  { id: 'cs.CC', name: 'Computational Complexity' },
  { id: 'cs.CE', name: 'Computational Engineering' },
  { id: 'cs.CG', name: 'Computational Geometry' },
  { id: 'cs.CL', name: 'Computation and Language' },
  { id: 'cs.CR', name: 'Cryptography and Security' },
  { id: 'cs.CV', name: 'Computer Vision' },
  { id: 'cs.CY', name: 'Computers and Society' },
  { id: 'cs.DB', name: 'Databases' },
  { id: 'cs.DC', name: 'Distributed Computing' },
  { id: 'cs.DL', name: 'Digital Libraries' },
  { id: 'cs.DM', name: 'Discrete Mathematics' },
  { id: 'cs.DS', name: 'Data Structures and Algorithms' },
  { id: 'cs.ET', name: 'Emerging Technologies' },
  { id: 'cs.FL', name: 'Formal Languages' },
  { id: 'cs.GL', name: 'General Literature' },
  { id: 'cs.GR', name: 'Graphics' },
  { id: 'cs.GT', name: 'Computer Science and Game Theory' },
  { id: 'cs.HC', name: 'Human-Computer Interaction' },
  { id: 'cs.IR', name: 'Information Retrieval' },
  { id: 'cs.IT', name: 'Information Theory' },
  { id: 'cs.LG', name: 'Machine Learning' },
  { id: 'cs.LO', name: 'Logic in Computer Science' },
  { id: 'cs.MA', name: 'Multiagent Systems' },
  { id: 'cs.MM', name: 'Multimedia' },
  { id: 'cs.MS', name: 'Mathematical Software' },
  { id: 'cs.NA', name: 'Numerical Analysis' },
  { id: 'cs.NE', name: 'Neural and Evolutionary Computing' },
  { id: 'cs.NI', name: 'Networking and Internet Architecture' },
  { id: 'cs.OH', name: 'Other Computer Science' },
  { id: 'cs.OS', name: 'Operating Systems' },
  { id: 'cs.PF', name: 'Performance' },
  { id: 'cs.PL', name: 'Programming Languages' },
  { id: 'cs.RO', name: 'Robotics' },
  { id: 'cs.SC', name: 'Symbolic Computation' },
  { id: 'cs.SD', name: 'Sound' },
  { id: 'cs.SE', name: 'Software Engineering' },
  { id: 'cs.SI', name: 'Social and Information Networks' },
  { id: 'cs.SY', name: 'Systems and Control' },

  // Economics
  { id: 'econ.EM', name: 'Econometrics' },
  { id: 'econ.GN', name: 'General Economics' },
  { id: 'econ.TH', name: 'Theoretical Economics' },

  // Electrical Engineering and Systems Science
  { id: 'eess.AS', name: 'Audio and Speech Processing' },
  { id: 'eess.IV', name: 'Image and Video Processing' },
  { id: 'eess.SP', name: 'Signal Processing' },
  { id: 'eess.SY', name: 'Systems and Control' },

  // Mathematics
  { id: 'math.AC', name: 'Commutative Algebra' },
  { id: 'math.AG', name: 'Algebraic Geometry' },
  { id: 'math.AP', name: 'Analysis of PDEs' },
  { id: 'math.AT', name: 'Algebraic Topology' },
  { id: 'math.CA', name: 'Classical Analysis and ODEs' },
  { id: 'math.CO', name: 'Combinatorics' },
  { id: 'math.CT', name: 'Category Theory' },
  { id: 'math.CV', name: 'Complex Variables' },
  { id: 'math.DG', name: 'Differential Geometry' },
  { id: 'math.DS', name: 'Dynamical Systems' },
  { id: 'math.FA', name: 'Functional Analysis' },
  { id: 'math.GM', name: 'General Mathematics' },
  { id: 'math.GN', name: 'General Topology' },
  { id: 'math.GR', name: 'Group Theory' },
  { id: 'math.GT', name: 'Geometric Topology' },
  { id: 'math.HO', name: 'History and Overview' },
  { id: 'math.IT', name: 'Information Theory' },
  { id: 'math.KT', name: 'K-Theory and Homology' },
  { id: 'math.LO', name: 'Logic' },
  { id: 'math.MG', name: 'Metric Geometry' },
  { id: 'math.MP', name: 'Mathematical Physics' },
  { id: 'math.NA', name: 'Numerical Analysis' },
  { id: 'math.NT', name: 'Number Theory' },
  { id: 'math.OA', name: 'Operator Algebras' },
  { id: 'math.OC', name: 'Optimization and Control' },
  { id: 'math.PR', name: 'Probability' },
  { id: 'math.QA', name: 'Quantum Algebra' },
  { id: 'math.RA', name: 'Rings and Algebras' },
  { id: 'math.RT', name: 'Representation Theory' },
  { id: 'math.SG', name: 'Symplectic Geometry' },
  { id: 'math.SP', name: 'Spectral Theory' },
  { id: 'math.ST', name: 'Statistics Theory' },

  // Physics
  { id: 'astro-ph.CO', name: 'Cosmology and Nongalactic Astrophysics' },
  { id: 'astro-ph.EP', name: 'Earth and Planetary Astrophysics' },
  { id: 'astro-ph.GA', name: 'Astrophysics of Galaxies' },
  { id: 'astro-ph.HE', name: 'High Energy Astrophysical Phenomena' },
  { id: 'astro-ph.IM', name: 'Instrumentation and Methods for Astrophysics' },
  { id: 'astro-ph.SR', name: 'Solar and Stellar Astrophysics' },
  { id: 'cond-mat.dis-nn', name: 'Disordered Systems and Neural Networks' },
  { id: 'cond-mat.mes-hall', name: 'Mesoscale and Nanoscale Physics' },
  { id: 'cond-mat.mtrl-sci', name: 'Materials Science' },
  { id: 'cond-mat.other', name: 'Other Condensed Matter' },
  { id: 'cond-mat.quant-gas', name: 'Quantum Gases' },
  { id: 'cond-mat.soft', name: 'Soft Condensed Matter' },
  { id: 'cond-mat.stat-mech', name: 'Statistical Mechanics' },
  { id: 'cond-mat.str-el', name: 'Strongly Correlated Electrons' },
  { id: 'cond-mat.supr-con', name: 'Superconductivity' },
  { id: 'gr-qc', name: 'General Relativity and Quantum Cosmology' },
  { id: 'hep-ex', name: 'High Energy Physics - Experiment' },
  { id: 'hep-lat', name: 'High Energy Physics - Lattice' },
  { id: 'hep-ph', name: 'High Energy Physics - Phenomenology' },
  { id: 'hep-th', name: 'High Energy Physics - Theory' },
  { id: 'math-ph', name: 'Mathematical Physics' },
  { id: 'nlin.AO', name: 'Adaptation and Self-Organizing Systems' },
  { id: 'nlin.CD', name: 'Chaotic Dynamics' },
  { id: 'nlin.CG', name: 'Cellular Automata and Lattice Gases' },
  { id: 'nlin.PS', name: 'Pattern Formation and Solitons' },
  { id: 'nlin.SI', name: 'Exactly Solvable and Integrable Systems' },
  { id: 'nucl-ex', name: 'Nuclear Experiment' },
  { id: 'nucl-th', name: 'Nuclear Theory' },
  { id: 'physics.acc-ph', name: 'Accelerator Physics' },
  { id: 'physics.ao-ph', name: 'Atmospheric and Oceanic Physics' },
  { id: 'physics.app-ph', name: 'Applied Physics' },
  { id: 'physics.atm-clus', name: 'Atomic and Molecular Clusters' },
  { id: 'physics.atom-ph', name: 'Atomic Physics' },
  { id: 'physics.bio-ph', name: 'Biological Physics' },
  { id: 'physics.chem-ph', name: 'Chemical Physics' },
  { id: 'physics.class-ph', name: 'Classical Physics' },
  { id: 'physics.comp-ph', name: 'Computational Physics' },
  { id: 'physics.data-an', name: 'Data Analysis' },
  { id: 'physics.ed-ph', name: 'Physics Education' },
  { id: 'physics.flu-dyn', name: 'Fluid Dynamics' },
  { id: 'physics.gen-ph', name: 'General Physics' },
  { id: 'physics.geo-ph', name: 'Geophysics' },
  { id: 'physics.hist-ph', name: 'History and Philosophy of Physics' },
  { id: 'physics.ins-det', name: 'Instrumentation and Detectors' },
  { id: 'physics.med-ph', name: 'Medical Physics' },
  { id: 'physics.optics', name: 'Optics' },
  { id: 'physics.plasm-ph', name: 'Plasma Physics' },
  { id: 'physics.pop-ph', name: 'Popular Physics' },
  { id: 'physics.soc-ph', name: 'Physics and Society' },
  { id: 'physics.space-ph', name: 'Space Physics' },
  { id: 'quant-ph', name: 'Quantum Physics' },

  // Quantitative Biology
  { id: 'q-bio.BM', name: 'Biomolecules' },
  { id: 'q-bio.CB', name: 'Cell Behavior' },
  { id: 'q-bio.GN', name: 'Genomics' },
  { id: 'q-bio.MN', name: 'Molecular Networks' },
  { id: 'q-bio.NC', name: 'Neurons and Cognition' },
  { id: 'q-bio.OT', name: 'Other Quantitative Biology' },
  { id: 'q-bio.PE', name: 'Populations and Evolution' },
  { id: 'q-bio.QM', name: 'Quantitative Methods' },
  { id: 'q-bio.SC', name: 'Subcellular Processes' },
  { id: 'q-bio.TO', name: 'Tissues and Organs' },

  // Quantitative Finance
  { id: 'q-fin.CP', name: 'Computational Finance' },
  { id: 'q-fin.EC', name: 'Economics' },
  { id: 'q-fin.GN', name: 'General Finance' },
  { id: 'q-fin.MF', name: 'Mathematical Finance' },
  { id: 'q-fin.PM', name: 'Portfolio Management' },
  { id: 'q-fin.PR', name: 'Pricing of Securities' },
  { id: 'q-fin.RM', name: 'Risk Management' },
  { id: 'q-fin.ST', name: 'Statistical Finance' },
  { id: 'q-fin.TR', name: 'Trading and Market Microstructure' },

  // Statistics
  { id: 'stat.AP', name: 'Applications' },
  { id: 'stat.CO', name: 'Computation' },
  { id: 'stat.ME', name: 'Methodology' },
  { id: 'stat.ML', name: 'Machine Learning' },
  { id: 'stat.OT', name: 'Other Statistics' },
  { id: 'stat.TH', name: 'Statistics Theory' },
] as const;
