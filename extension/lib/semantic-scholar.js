// Semantic Scholar API integration for enriching paper metadata
// Provides better citation counts and correct conference/venue names

const S2_API = 'https://api.semanticscholar.org/graph/v1';
const S2_FIELDS = 'citationCount,venue,publicationVenue,externalIds,year,title';

// Rate-limit cooldown: skip all S2 calls until this timestamp (per endpoint)
let rateLimitUntil = { paper: 0, search: 0 };

/**
 * Lookup a paper on Semantic Scholar by identifier or title.
 * Returns { citationCount, venue, venueShort, venueType, externalIds, year, title, url } or null.
 *
 * @param {{ type: string, id: string }} paperInfo - Paper identifier
 * @returns {Promise<Object|null>}
 */
export async function lookupS2(paperInfo) {
  if (!paperInfo?.type || !paperInfo?.id) return null;

  // For title_search, use the title match endpoint
  if (paperInfo.type === 'title_search') {
    return searchS2ByTitle(paperInfo.id);
  }

  const paperId = buildS2PaperId(paperInfo);
  if (!paperId) return null;

  // Try direct lookup first (unless rate-limited)
  if (Date.now() >= rateLimitUntil.paper) {
    const url = `${S2_API}/paper/${encodeURIComponent(paperId)}?fields=${S2_FIELDS}`;
    const result = await fetchS2Paper(url, 'paper');
    if (result) return result;
  }

  // Fallback: try title search via the search/match endpoint (separate rate limit)
  if (paperInfo.title && Date.now() >= rateLimitUntil.search) {
    console.log('[Paperswipe] S2 direct lookup missed, trying title search fallback');
    return searchS2ByTitle(paperInfo.title);
  }

  // Both endpoints exhausted
  if (Date.now() < rateLimitUntil.paper && Date.now() < rateLimitUntil.search) {
    console.log('[Paperswipe] S2 both endpoints rate-limited');
    throw new Error('S2_RATE_LIMITED');
  }

  return null;
}

/**
 * Search S2 by title using the match endpoint.
 * Returns the single best-matching paper or null.
 */
async function searchS2ByTitle(title) {
  if (!title || title.length < 5) return null;

  if (Date.now() < rateLimitUntil.search) {
    console.log('[Paperswipe] S2 search skipped (cooldown)');
    throw new Error('S2_RATE_LIMITED');
  }

  const url = `${S2_API}/paper/search/match?query=${encodeURIComponent(title)}&fields=${S2_FIELDS}`;
  return fetchS2Paper(url, 'search');
}

/**
 * Fetch and parse an S2 paper response.
 * Handles both flat responses (/paper/{id}) and wrapped responses (/paper/search/match → { data: [...] }).
 */
async function fetchS2Paper(url, endpoint = 'paper') {
  try {
    console.log('[Paperswipe] S2 fetch:', url);
    const response = await fetch(url);

    if (response.status === 404) {
      console.log('[Paperswipe] S2 paper not found (404)');
      return null;
    }
    if (response.status === 429) {
      rateLimitUntil[endpoint] = Date.now() + 5 * 60 * 1000;
      console.warn(`[Paperswipe] S2 ${endpoint} rate limited (429), cooling down 5 min`);
      throw new Error('S2_RATE_LIMITED');
    }
    if (!response.ok) {
      console.warn('[Paperswipe] S2 API error:', response.status);
      return null;
    }

    const json = await response.json();

    // Unwrap search/match response: { data: [paper, ...] } → paper
    const paper = json.data ? json.data[0] : json;
    if (!paper || !paper.paperId) {
      console.log('[Paperswipe] S2 response has no paper data');
      return null;
    }

    // Extract venue info
    const venueShort = paper.venue || null;
    const venueFull = paper.publicationVenue?.name || null;
    const venueType = paper.publicationVenue?.type || null;

    const s2Url = `https://www.semanticscholar.org/paper/${paper.paperId}`;

    console.log('[Paperswipe] S2 result:', paper.title, '| citations:', paper.citationCount, '| venue:', venueShort || venueFull || 'none');

    return {
      citationCount: paper.citationCount ?? 0,
      venue: venueFull,
      venueShort,
      venueType,
      externalIds: paper.externalIds || {},
      year: paper.year,
      title: paper.title,
      url: s2Url,
    };
  } catch (error) {
    if (error?.message === 'S2_RATE_LIMITED') throw error;
    console.error('[Paperswipe] S2 lookup failed:', error);
    return null;
  }
}

/**
 * Build Semantic Scholar paper ID from our paperInfo format.
 * S2 accepts: DOI:{doi}, ARXIV:{arxivId}, PMID:{pmid}, CorpusId:{id}
 */
function buildS2PaperId(paperInfo) {
  if (!paperInfo?.type || !paperInfo?.id) return null;

  switch (paperInfo.type) {
    case 'arxiv':
      return `ARXIV:${paperInfo.id.replace(/v\d+$/, '')}`;
    case 'doi':
      return `DOI:${paperInfo.id.replace(/^https?:\/\/doi\.org\//, '')}`;
    case 'pmid':
      return `PMID:${paperInfo.id}`;
    default:
      // If the id looks like a DOI, try that
      if (paperInfo.id.startsWith('10.')) {
        return `DOI:${paperInfo.id}`;
      }
      return null;
  }
}
