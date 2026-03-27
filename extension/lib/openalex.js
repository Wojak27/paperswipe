// OpenAlex API integration for paper lookups

const OPENALEX_API = 'https://api.openalex.org';

// Polite pool email (optional but recommended)
const MAILTO = 'paperswipe-extension@example.com';

/**
 * Lookup a paper by arXiv ID
 * @param {string} arxivId - e.g., "2501.12345"
 * @returns {Promise<Object|null>} OpenAlex work object or null
 */
export async function lookupByArxiv(arxivId) {
  // Clean the arXiv ID (remove version suffix if present)
  const cleanId = arxivId.replace(/v\d+$/, '');

  // Try the direct ID format first
  let filter = `ids.arxiv:${cleanId}`;
  let url = `${OPENALEX_API}/works?filter=${encodeURIComponent(filter)}&mailto=${MAILTO}`;

  try {
    let response = await fetch(url);

    if (response.ok) {
      const data = await response.json();
      if (data.results && data.results.length > 0) {
        return data.results[0];
      }
    }

    // Try with full URL format as fallback
    filter = `ids.arxiv:https://arxiv.org/abs/${cleanId}`;
    url = `${OPENALEX_API}/works?filter=${encodeURIComponent(filter)}&mailto=${MAILTO}`;

    response = await fetch(url);
    if (response.ok) {
      const data = await response.json();
      if (data.results && data.results.length > 0) {
        return data.results[0];
      }
    }

    // Try via arXiv DOI (10.48550/arXiv.XXXX.XXXXX) as final fallback
    const arxivDoi = `10.48550/arXiv.${cleanId}`;
    url = `${OPENALEX_API}/works?filter=doi:${encodeURIComponent(arxivDoi)}&mailto=${MAILTO}`;

    response = await fetch(url);
    if (response.ok) {
      const data = await response.json();
      if (data.results && data.results.length > 0) {
        return data.results[0];
      }
    }

    return null;
  } catch (error) {
    console.error('[Paperswipe] OpenAlex lookup failed:', error);
    return null;
  }
}

/**
 * Lookup a paper by DOI
 * @param {string} doi - e.g., "10.1101/2024.01.01.123456"
 * @returns {Promise<Object|null>} OpenAlex work object or null
 */
export async function lookupByDoi(doi) {
  // Clean DOI (remove URL prefix if present)
  const cleanDoi = doi.replace(/^https?:\/\/doi\.org\//, '');
  // Use filter API for DOI lookup as it handles encoding better
  const url = `${OPENALEX_API}/works?filter=doi:${encodeURIComponent(cleanDoi)}&mailto=${MAILTO}`;

  try {
    const response = await fetch(url);
    if (!response.ok) {
      if (response.status === 404) {
        return null; // Paper not in OpenAlex
      }
      console.error('[Paperswipe] OpenAlex API error:', response.status);
      return null;
    }

    const data = await response.json();
    if (data.results && data.results.length > 0) {
      return data.results[0];
    }
    return null;
  } catch (error) {
    console.error('[Paperswipe] OpenAlex lookup failed:', error);
    return null;
  }
}

/**
 * Lookup a paper by OpenAlex ID
 * @param {string} openalexId - e.g., "W2741809807" or full URL
 * @returns {Promise<Object|null>} OpenAlex work object or null
 */
export async function lookupById(openalexId) {
  // Extract short ID if full URL provided
  const shortId = openalexId.replace('https://openalex.org/', '');
  const url = `${OPENALEX_API}/works/${shortId}?mailto=${MAILTO}`;

  try {
    const response = await fetch(url);
    if (!response.ok) {
      console.error('OpenAlex API error:', response.status);
      return null;
    }

    return await response.json();
  } catch (error) {
    console.error('OpenAlex lookup failed:', error);
    return null;
  }
}

/**
 * Lookup a paper based on detected paper info
 * @param {Object} paperInfo - Object with type ('arxiv', 'doi', 'openalex') and id
 * @returns {Promise<Object|null>} OpenAlex work object or null
 */
export async function lookupPaper(paperInfo) {

  if (!paperInfo || !paperInfo.type || !paperInfo.id) {
    return null;
  }

  let result = null;

  switch (paperInfo.type) {
    case 'arxiv':
      result = await lookupByArxiv(paperInfo.id);
      break;
    case 'doi':
      result = await lookupByDoi(paperInfo.id);
      break;
    case 'openalex':
      result = await lookupById(paperInfo.id);
      break;
    case 'pmid':
      result = await lookupByPmid(paperInfo.id);
      break;
    case 'title_search':
      const titleResults = await searchOpenAlex(paperInfo.id);
      result = titleResults.length > 0 ? titleResults[0] : null;
      break;
    default:
      // Try DOI as fallback for unknown types
      if (paperInfo.id.startsWith('10.')) {
        result = await lookupByDoi(paperInfo.id);
      } else {
        console.warn('[Paperswipe] Unknown paper type:', paperInfo.type);
      }
  }

  // If DOI lookup failed and we have an arXiv ID fallback, try that
  if (!result && paperInfo.arxivId) {
    result = await lookupByArxiv(paperInfo.arxivId);
  }

  // If OpenAlex doesn't have this arXiv paper yet, fall back to the arXiv API
  if (!result) {
    const arxivId = paperInfo.type === 'arxiv' ? paperInfo.id : paperInfo.arxivId;
    if (arxivId) {
      result = await lookupByArxivApi(arxivId);
    }
  }

  return result;
}

/**
 * Fetch paper metadata from the arXiv Atom API as a fallback
 * when OpenAlex hasn't indexed a new paper yet.
 * Returns a synthetic work object matching the OpenAlex shape.
 * @param {string} arxivId - e.g., "2501.12345"
 * @returns {Promise<Object|null>} Synthetic work object or null
 */
export async function lookupByArxivApi(arxivId) {
  const cleanId = arxivId.replace(/v\d+$/, '');
  const url = `https://export.arxiv.org/api/query?id_list=${cleanId}`;

  try {
    const response = await fetch(url);
    if (!response.ok) return null;

    const xml = await response.text();
    const parser = new DOMParser();
    const doc = parser.parseFromString(xml, 'text/xml');

    const entry = doc.querySelector('entry');
    if (!entry) return null;

    // Check for error (arXiv returns an entry with no title for invalid IDs)
    const title = entry.querySelector('title')?.textContent?.trim();
    if (!title || title === 'Error') return null;

    const abstract = entry.querySelector('summary')?.textContent?.trim() || null;
    const published = entry.querySelector('published')?.textContent?.trim() || null;

    // Parse authors
    const authorEls = entry.querySelectorAll('author');
    const authorships = Array.from(authorEls).map((el, i) => ({
      author_position: i === 0 ? 'first' : (i === authorEls.length - 1 ? 'last' : 'middle'),
      author: {
        id: null,
        display_name: el.querySelector('name')?.textContent?.trim() || 'Unknown',
      },
      institutions: [],
    }));

    // Parse categories
    const categoryEls = entry.querySelectorAll('category');
    const categories = Array.from(categoryEls).map(el => el.getAttribute('term')).filter(Boolean);

    // Build a synthetic OpenAlex-shaped work object
    return {
      id: `https://openalex.org/arxiv:${cleanId}`,
      doi: `https://doi.org/10.48550/arXiv.${cleanId}`,
      title,
      abstract,
      publication_date: published ? published.split('T')[0] : null,
      publication_year: published ? parseInt(published.slice(0, 4)) : null,
      type: 'preprint',
      language: 'en',
      cited_by_count: 0,
      is_retracted: false,
      open_access: {
        is_oa: true,
        oa_status: 'green',
        oa_url: `https://arxiv.org/pdf/${cleanId}`,
      },
      primary_location: {
        source: { display_name: 'arXiv', type: 'repository' },
        pdf_url: `https://arxiv.org/pdf/${cleanId}`,
        version: 'submittedVersion',
      },
      locations: [{
        source: { display_name: 'arXiv', type: 'repository' },
        pdf_url: `https://arxiv.org/pdf/${cleanId}`,
        landing_page_url: `https://arxiv.org/abs/${cleanId}`,
        is_oa: true,
        version: 'submittedVersion',
      }],
      authorships,
      topics: categories.map(c => ({ display_name: c })),
      referenced_works: [],
      related_works: [],
      _source: 'arxiv_api',
    };
  } catch (error) {
    console.error('[Paperswipe] arXiv API lookup failed:', error);
    return null;
  }
}

/**
 * Extract short OpenAlex ID from full ID
 * @param {string} fullId - e.g., "https://openalex.org/W2741809807"
 * @returns {string} Short ID, e.g., "W2741809807"
 */
export function getShortId(fullId) {
  if (!fullId) return null;
  return fullId.replace('https://openalex.org/', '');
}

/**
 * Format authors for display
 * @param {Array} authorships - OpenAlex authorships array
 * @returns {string} Formatted author string
 */
export function formatAuthors(authorships) {
  if (!authorships || authorships.length === 0) {
    return 'Unknown authors';
  }

  const authors = authorships.map(a => a.author?.display_name).filter(Boolean);

  if (authors.length === 0) {
    return 'Unknown authors';
  }

  if (authors.length <= 3) {
    return authors.join(', ');
  }

  return `${authors.slice(0, 2).join(', ')} et al.`;
}

/**
 * Format publication info for display
 * @param {Object} work - OpenAlex work object
 * @returns {string} Formatted publication info
 */
export function formatPublicationInfo(work) {
  const parts = [];

  if (work.publication_year) {
    parts.push(work.publication_year);
  }

  if (work.primary_location?.source?.display_name) {
    parts.push(work.primary_location.source.display_name);
  } else if (work.host_venue?.display_name) {
    parts.push(work.host_venue.display_name);
  }

  if (work.cited_by_count > 0) {
    parts.push(`${work.cited_by_count} citations`);
  }

  return parts.join(' • ') || 'No publication info';
}

/**
 * Search OpenAlex for papers by title/query
 * @param {string} query - Search query (title, keywords)
 * @returns {Promise<Array>} Array of OpenAlex work objects
 */
export async function searchOpenAlex(query) {
  const url = `${OPENALEX_API}/works?search=${encodeURIComponent(query)}&per_page=10&mailto=${MAILTO}`;

  try {
    const response = await fetch(url);
    if (!response.ok) {
      console.error('OpenAlex search error:', response.status);
      return [];
    }

    const data = await response.json();
    return data.results || [];
  } catch (error) {
    console.error('OpenAlex search failed:', error);
    return [];
  }
}

/**
 * Lookup by PubMed ID (PMID)
 * @param {string} pmid - PubMed ID
 * @returns {Promise<Object|null>} OpenAlex work object or null
 */
export async function lookupByPmid(pmid) {
  const filter = `ids.pmid:${pmid}`;
  const url = `${OPENALEX_API}/works?filter=${encodeURIComponent(filter)}&mailto=${MAILTO}`;

  try {
    const response = await fetch(url);
    if (!response.ok) {
      return null;
    }

    const data = await response.json();
    if (data.results && data.results.length > 0) {
      return data.results[0];
    }
    return null;
  } catch (error) {
    console.error('OpenAlex PMID lookup failed:', error);
    return null;
  }
}
