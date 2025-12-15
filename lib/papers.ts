import { normalizeArxivId } from './ids';
import * as openalex from './openalex';

/**
 * Paper API - Unified interface for academic paper discovery
 * Powered by OpenAlex for broad coverage and scalability
 *
 * This module provides a unified interface for fetching academic papers
 * from multiple sources using OpenAlex as the backend. OpenAlex provides:
 * - 100,000 requests per day (vs arXiv's 3 requests per second)
 * - Coverage of papers from arXiv, bioRxiv, medRxiv, PubMed, CrossRef, and more
 * - No authentication required
 * - Rich metadata including citations, venues, and topics
 */

export interface Paper {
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
  doi?: string; // Digital Object Identifier for Unpaywall lookup
  // Additional fields from OpenAlex
  cited_by_count?: number;
  source?: 'arxiv' | 'openalex' | 'biorxiv' | 'medrxiv';
  venue?: string; // Conference, journal, or preprint server name
  topics?: Array<{ name: string; score: number }>;
  alternate_pdf_urls?: string[]; // Backup URLs if primary fails
}

// Backward compatibility alias
export type ArxivPaper = Paper;

/**
 * Convert OpenAlex paper to Paper format
 */
function convertOpenAlexToPaper(paper: openalex.OpenAlexPaper): Paper {
  // Extract version from arxiv_id if available, otherwise default to 1
  const version = paper.arxiv_id ? (parseInt(paper.arxiv_id.split('v')[1] || '1', 10) || 1) : 1;

  // Determine source from arxiv_id or pdf_url
  let source: 'arxiv' | 'openalex' | 'biorxiv' | 'medrxiv' = 'openalex';
  if (paper.arxiv_id) {
    source = 'arxiv';
  } else if (paper.pdf_url.includes('biorxiv.org')) {
    source = 'biorxiv';
  } else if (paper.pdf_url.includes('medrxiv.org')) {
    source = 'medrxiv';
  }

  return {
    id: paper.arxiv_id || paper.id,
    version,
    title: paper.title,
    abstract: paper.abstract || '',
    authors: paper.authors,
    categories: paper.categories,
    published_at: paper.published_at,
    pdf_url: paper.pdf_url,
    abs_url: paper.abs_url,
    code_url: paper.code_url,
    doi: paper.doi,
    cited_by_count: paper.cited_by_count,
    source,
    venue: paper.venue || undefined,
    topics: paper.topics,
    alternate_pdf_urls: paper.alternate_pdf_urls,
  };
}

/**
 * Convert database paper to Paper format
 * Handles the mapping from database column names (citation_count) to Paper interface field names (cited_by_count)
 */
export function convertDatabasePaper(dbPaper: any): Paper {
  // Extract version from ID if it contains version suffix (e.g., "2301.12345v1")
  const version = dbPaper.version || 1;

  // Determine source from database source column or infer from pdf_url
  let source: 'arxiv' | 'openalex' | 'biorxiv' | 'medrxiv' = dbPaper.source || 'arxiv';
  if (!dbPaper.source) {
    if (dbPaper.pdf_url?.includes('biorxiv.org')) {
      source = 'biorxiv';
    } else if (dbPaper.pdf_url?.includes('medrxiv.org')) {
      source = 'medrxiv';
    } else {
      source = 'arxiv';
    }
  }

  return {
    id: dbPaper.id,
    version,
    title: dbPaper.title,
    abstract: dbPaper.abstract || '',
    authors: Array.isArray(dbPaper.authors) ? dbPaper.authors : [],
    categories: Array.isArray(dbPaper.categories) ? dbPaper.categories : [],
    published_at: dbPaper.published_at,
    pdf_url: dbPaper.pdf_url,
    abs_url: dbPaper.abs_url,
    code_url: dbPaper.code_url,
    cited_by_count: dbPaper.citation_count, // Map database column to interface field
    source,
    venue: dbPaper.venue,
    topics: dbPaper.topics || [],
  };
}

// Backward compatibility alias
export const convertDatabasePaperToArxiv = convertDatabasePaper;

/**
 * Fetch papers from OpenAlex by category with pagination support
 * Note: OpenAlex doesn't have category filtering like arXiv, so we search by keywords
 */
export async function fetchRecentByCategoriesPaginated(
  categories: string[],
  maxResults = 20,
  start = 0
): Promise<Paper[]> {
  // For backward compatibility, we'll search by category keywords
  // Maps arXiv categories to OpenAlex search terms
  const categoryKeywords = categories
    .map(cat => getCategoryKeyword(cat))
    .filter(Boolean)
    .join(' OR ');

  if (!categoryKeywords) {
    return [];
  }

  try {
    const papers = await openalex.advancedSearch({
      keywords: categoryKeywords,
      maxResults: Math.min(maxResults + start, 200),
      page: Math.floor(start / 200) + 1,
      sortBy: 'publication_date',
    });

    return papers
      .slice(start % 200, (start % 200) + maxResults)
      .map(convertOpenAlexToPaper);
  } catch (error) {
    console.error('[arXiv] Error fetching papers by categories:', error);
    return [];
  }
}

/**
 * Fetch papers from OpenAlex by category
 */
export async function fetchRecentByCategories(
  categories: string[],
  maxResults = 100
): Promise<Paper[]> {
  const categoryKeywords = categories
    .map(cat => getCategoryKeyword(cat))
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

    console.log(`[arXiv] Fetched ${papers.length} papers for categories ${categories.join(',')}`);
    return papers.map(convertOpenAlexToPaper);
  } catch (error) {
    console.error('Error fetching from arXiv:', error);
    return [];
  }
}

/**
 * Fetch a single paper by ID from OpenAlex
 * Tries arXiv ID first, then falls back to OpenAlex ID
 */
export async function fetchById(arxivId: string): Promise<Paper | null> {
  const normalizedId = normalizeArxivId(arxivId);
  if (!normalizedId) return null;

  try {
    // Try to fetch by arXiv ID
    const paper = await openalex.fetchByArxivId(normalizedId);
    if (paper) {
      return convertOpenAlexToPaper(paper);
    }

    // Fallback: try as OpenAlex ID
    const paper2 = await openalex.fetchById(normalizedId);
    if (paper2) {
      return convertOpenAlexToPaper(paper2);
    }

    return null;
  } catch (error) {
    console.error(`Error fetching arXiv paper ${arxivId}:`, error);
    return null;
  }
}

/**
 * Fetch multiple papers by IDs (batch fetch)
 */
export async function fetchByIds(arxivIds: string[]): Promise<Paper[]> {
  const normalizedIds = arxivIds
    .map(normalizeArxivId)
    .filter((id): id is string => id !== null);

  if (normalizedIds.length === 0) return [];

  try {
    const papers: Paper[] = [];

    for (const id of normalizedIds) {
      const paper = await fetchById(id);
      if (paper) {
        papers.push(paper);
      }
    }

    return papers;
  } catch (error) {
    console.error('Error fetching arXiv papers:', error);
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
): Promise<Paper[]> {
  const sanitizedQuery = query
    .replace(/["'""`´''""]/g, '')
    .trim();

  if (!sanitizedQuery) {
    console.log('[arXiv] Query empty after sanitization, skipping search');
    return [];
  }

  try {
    let searchQuery = sanitizedQuery;

    // Add category filters if provided
    if (categories && categories.length > 0) {
      const categoryKeywords = categories
        .map(cat => getCategoryKeyword(cat))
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
      maxResults: Math.min(maxResults + start, 200),
      page: Math.floor(start / 200) + 1,
      sortBy: oaSortBy as any,
      sinceDate,
      sources,
    });

    const result = papers
      .slice(start % 200, (start % 200) + maxResults)
      .map(convertOpenAlexToPaper);

    console.log(`[arXiv] Keyword search "${query}" found ${result.length} papers`);
    return result;
  } catch (error) {
    console.error(`Error searching arXiv for "${query}":`, error);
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
): Promise<Paper[]> {
  try {
    const papers = await openalex.searchByAuthor(
      authorName,
      Math.min(maxResults + start, 200),
      Math.floor(start / 200) + 1
    );

    const result = papers
      .slice(start % 200, (start % 200) + maxResults)
      .map(convertOpenAlexToPaper);

    console.log(`[arXiv] Author search "${authorName}" found ${result.length} papers`);
    return result;
  } catch (error) {
    console.error(`Error searching arXiv for author "${authorName}":`, error);
    return [];
  }
}

/**
 * Advanced search with multiple criteria
 */
export interface ArxivSearchParams {
  keywords?: string;
  author?: string;
  categories?: string[];
  sinceDate?: Date;
  maxResults?: number;
  start?: number;
}

export async function advancedSearch(params: ArxivSearchParams): Promise<Paper[]> {
  const {
    keywords,
    author,
    categories,
    sinceDate,
    maxResults = 50,
    start = 0
  } = params;

  if (!keywords && !author && (!categories || categories.length === 0)) {
    console.warn('[arXiv] No search criteria provided');
    return [];
  }

  try {
    let searchQuery = '';

    if (keywords) {
      searchQuery += keywords;
    }

    if (categories && categories.length > 0) {
      const categoryKeywords = categories
        .map(cat => getCategoryKeyword(cat))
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
      maxResults: Math.min(maxResults + start, 200),
      page: Math.floor(start / 200) + 1,
      sortBy: 'publication_date',
    });

    const result = papers
      .slice(start % 200, (start % 200) + maxResults)
      .map(convertOpenAlexToPaper);

    console.log(`[arXiv] Advanced search found ${result.length} papers`);
    return result;
  } catch (error) {
    console.error('[arXiv] Error in advanced search:', error);
    return [];
  }
}

/**
 * Map arXiv categories to OpenAlex search keywords
 */
function getCategoryKeyword(category: string): string {
  const categoryMap: Record<string, string> = {
    // Computer Science
    'cs.AI': 'artificial intelligence',
    'cs.AR': 'hardware architecture',
    'cs.CC': 'computational complexity',
    'cs.CE': 'computational engineering',
    'cs.CG': 'computational geometry',
    'cs.CL': 'natural language processing',
    'cs.CR': 'cryptography security',
    'cs.CV': 'computer vision',
    'cs.CY': 'computers society',
    'cs.DB': 'databases',
    'cs.DC': 'distributed computing',
    'cs.DL': 'digital libraries',
    'cs.DM': 'discrete mathematics',
    'cs.DS': 'data structures algorithms',
    'cs.ET': 'emerging technologies',
    'cs.FL': 'formal languages',
    'cs.GL': 'computer science literature',
    'cs.GR': 'graphics',
    'cs.GT': 'game theory',
    'cs.HC': 'human computer interaction',
    'cs.IR': 'information retrieval',
    'cs.IT': 'information theory',
    'cs.LG': 'machine learning',
    'cs.LO': 'logic computer science',
    'cs.MA': 'multiagent systems',
    'cs.MM': 'multimedia',
    'cs.MS': 'mathematical software',
    'cs.NA': 'numerical analysis',
    'cs.NE': 'neural networks evolutionary computing',
    'cs.NI': 'networking internet',
    'cs.OH': 'computer science',
    'cs.OS': 'operating systems',
    'cs.PF': 'performance',
    'cs.PL': 'programming languages',
    'cs.RO': 'robotics',
    'cs.SC': 'symbolic computation',
    'cs.SD': 'sound audio',
    'cs.SE': 'software engineering',
    'cs.SI': 'social networks',
    'cs.SY': 'systems control',

    // Economics
    'econ.EM': 'econometrics',
    'econ.GN': 'economics',
    'econ.TH': 'economic theory',

    // Electrical Engineering
    'eess.AS': 'audio speech processing',
    'eess.IV': 'image video processing',
    'eess.SP': 'signal processing',
    'eess.SY': 'systems control',

    // Mathematics
    'math.AC': 'commutative algebra',
    'math.AG': 'algebraic geometry',
    'math.AP': 'analysis PDEs',
    'math.AT': 'algebraic topology',
    'math.CA': 'classical analysis ODEs',
    'math.CO': 'combinatorics',
    'math.CT': 'category theory',
    'math.CV': 'complex variables',
    'math.DG': 'differential geometry',
    'math.DS': 'dynamical systems',
    'math.FA': 'functional analysis',
    'math.GM': 'mathematics',
    'math.GN': 'general topology',
    'math.GR': 'group theory',
    'math.GT': 'geometric topology',
    'math.HO': 'history mathematics',
    'math.IT': 'information theory',
    'math.KT': 'K-theory homology',
    'math.LO': 'mathematical logic',
    'math.MG': 'metric geometry',
    'math.MP': 'mathematical physics',
    'math.NA': 'numerical analysis',
    'math.NT': 'number theory',
    'math.OA': 'operator algebras',
    'math.OC': 'optimization control',
    'math.PR': 'probability',
    'math.QA': 'quantum algebra',
    'math.RA': 'rings algebras',
    'math.RT': 'representation theory',
    'math.SG': 'symplectic geometry',
    'math.SP': 'spectral theory',
    'math.ST': 'statistics theory',

    // Physics
    'astro-ph.CO': 'cosmology astrophysics',
    'astro-ph.EP': 'planetary astrophysics',
    'astro-ph.GA': 'galaxies astrophysics',
    'astro-ph.HE': 'high energy astrophysics',
    'astro-ph.IM': 'astrophysics instrumentation',
    'astro-ph.SR': 'stellar astrophysics',
    'cond-mat.dis-nn': 'disordered systems neural networks',
    'cond-mat.mes-hall': 'mesoscale nanoscale physics',
    'cond-mat.mtrl-sci': 'materials science',
    'cond-mat.other': 'condensed matter',
    'cond-mat.quant-gas': 'quantum gases',
    'cond-mat.soft': 'soft condensed matter',
    'cond-mat.stat-mech': 'statistical mechanics',
    'cond-mat.str-el': 'strongly correlated electrons',
    'cond-mat.supr-con': 'superconductivity',
    'gr-qc': 'general relativity quantum cosmology',
    'hep-ex': 'high energy physics experiment',
    'hep-lat': 'lattice field theory',
    'hep-ph': 'high energy physics phenomenology',
    'hep-th': 'high energy physics theory',
    'math-ph': 'mathematical physics',
    'nlin.AO': 'adaptation self-organizing',
    'nlin.CD': 'chaotic dynamics',
    'nlin.CG': 'cellular automata',
    'nlin.PS': 'pattern formation solitons',
    'nlin.SI': 'integrable systems',
    'nucl-ex': 'nuclear experiment',
    'nucl-th': 'nuclear theory',
    'physics.acc-ph': 'accelerator physics',
    'physics.ao-ph': 'atmospheric oceanic physics',
    'physics.app-ph': 'applied physics',
    'physics.atm-clus': 'atomic molecular clusters',
    'physics.atom-ph': 'atomic physics',
    'physics.bio-ph': 'biological physics',
    'physics.chem-ph': 'chemical physics',
    'physics.class-ph': 'classical physics',
    'physics.comp-ph': 'computational physics',
    'physics.data-an': 'data analysis statistics',
    'physics.ed-ph': 'physics education',
    'physics.flu-dyn': 'fluid dynamics',
    'physics.gen-ph': 'physics',
    'physics.geo-ph': 'geophysics',
    'physics.hist-ph': 'history philosophy physics',
    'physics.ins-det': 'instrumentation detectors',
    'physics.med-ph': 'medical physics',
    'physics.optics': 'optics',
    'physics.plasm-ph': 'plasma physics',
    'physics.pop-ph': 'popular physics',
    'physics.soc-ph': 'physics society',
    'physics.space-ph': 'space physics',
    'quant-ph': 'quantum physics',

    // Quantitative Biology
    'q-bio.BM': 'biomolecules',
    'q-bio.CB': 'cell behavior',
    'q-bio.GN': 'genomics',
    'q-bio.MN': 'molecular networks',
    'q-bio.NC': 'neuroscience cognition',
    'q-bio.OT': 'quantitative biology',
    'q-bio.PE': 'populations evolution',
    'q-bio.QM': 'quantitative methods biology',
    'q-bio.SC': 'subcellular processes',
    'q-bio.TO': 'tissues organs',

    // Quantitative Finance
    'q-fin.CP': 'computational finance',
    'q-fin.EC': 'economics',
    'q-fin.GN': 'finance',
    'q-fin.MF': 'mathematical finance',
    'q-fin.PM': 'portfolio management',
    'q-fin.PR': 'pricing securities',
    'q-fin.RM': 'risk management',
    'q-fin.ST': 'statistical finance',
    'q-fin.TR': 'trading market microstructure',

    // Statistics
    'stat.AP': 'statistics applications',
    'stat.CO': 'computational statistics',
    'stat.ME': 'statistical methodology',
    'stat.ML': 'statistical machine learning',
    'stat.OT': 'statistics',
    'stat.TH': 'statistics theory',
  };

  return categoryMap[category] || '';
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
