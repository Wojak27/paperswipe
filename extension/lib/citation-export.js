// Citation export utilities for the extension popup
// Generates BibTeX and RIS from OpenAlex work objects
// When S2 data is available, uses it to enrich venue/conference info

/**
 * Resolve the best venue name and entry type using S2 + OpenAlex data.
 * S2 knows the published venue (e.g., "ICCV") even for arXiv preprints.
 */
function resolveVenue(work, s2Data) {
  const oaVenue = work.primary_location?.source?.display_name || '';
  let oaType = work.type; // e.g. 'posted-content', 'proceedings-article', 'journal-article'

  if (!s2Data) return { venue: oaVenue, type: oaType };

  // S2 venue: prefer full name, fall back to short
  const s2Venue = s2Data.venue || s2Data.venueShort || '';
  const s2VenueType = s2Data.venueType; // 'conference' | 'journal' | null

  // If S2 has a venue and OA only has arXiv/preprint, prefer S2
  const oaIsPreprint = !oaVenue || /arxiv|preprint|biorxiv|medrxiv|ssrn/i.test(oaVenue);

  if (s2Venue && oaIsPreprint) {
    // Upgrade type based on S2 venue type
    if (s2VenueType === 'conference') oaType = 'proceedings-article';
    else if (s2VenueType === 'journal') oaType = 'journal-article';
    return { venue: s2Venue, type: oaType };
  }

  // If both have a venue, prefer OA (more complete official name) unless it's a preprint source
  return { venue: oaVenue, type: oaType };
}

/**
 * Get the best DOI available from OpenAlex + S2 data
 */
function resolveDoi(work, s2Data) {
  const oaDoi = work.doi?.replace(/^https?:\/\/doi\.org\//, '') || '';
  if (oaDoi) return oaDoi;
  // S2 may have a DOI that OpenAlex doesn't
  return s2Data?.externalIds?.DOI || '';
}

/**
 * Generate BibTeX entry from an OpenAlex work object, enriched with S2 data
 * @param {Object} work - OpenAlex work object
 * @param {Object} [s2Data] - Semantic Scholar data (optional)
 * @returns {string} BibTeX entry
 */
export function generateBibTeX(work, s2Data) {
  const { venue, type: resolvedType } = resolveVenue(work, s2Data);
  const year = work.publication_year || new Date().getFullYear();
  const firstAuthor = work.authorships?.[0]?.author?.display_name || 'unknown';
  const lastName = firstAuthor.split(/\s+/).pop().toLowerCase().replace(/[^a-z]/g, '');
  const citationKey = `${lastName}${year}`;

  // Determine entry type
  const type = resolvedType === 'proceedings-article' ? 'inproceedings' : 'article';

  // Format authors: "Last, First and Last, First"
  const authors = (work.authorships || [])
    .map(a => {
      const name = a.author?.display_name || '';
      const parts = name.trim().split(/\s+/);
      if (parts.length === 0) return '';
      const surname = parts[parts.length - 1];
      const firstname = parts.slice(0, -1).join(' ');
      return firstname ? `${surname}, ${firstname}` : surname;
    })
    .filter(Boolean)
    .join(' and ');

  const doi = resolveDoi(work, s2Data);

  let entry = `@${type}{${citationKey},\n`;
  entry += `  title = {${sanitize(work.title || '')}},\n`;
  if (authors) entry += `  author = {${authors}},\n`;
  entry += `  year = {${year}},\n`;

  if (venue) {
    const field = type === 'inproceedings' ? 'booktitle' : 'journal';
    entry += `  ${field} = {${sanitize(venue)}},\n`;
  }

  if (work.biblio?.volume) entry += `  volume = {${work.biblio.volume}},\n`;
  if (work.biblio?.issue) entry += `  number = {${work.biblio.issue}},\n`;
  if (work.biblio?.first_page) {
    const pages = work.biblio.last_page
      ? `${work.biblio.first_page}--${work.biblio.last_page}`
      : work.biblio.first_page;
    entry += `  pages = {${pages}},\n`;
  }

  if (doi) entry += `  doi = {${doi}},\n`;

  const url = work.doi || work.open_access?.oa_url || '';
  if (url) entry += `  url = {${url}},\n`;

  entry += '}';
  return entry;
}

/**
 * Generate RIS entry from an OpenAlex work object, enriched with S2 data
 * @param {Object} work - OpenAlex work object
 * @param {Object} [s2Data] - Semantic Scholar data (optional)
 * @returns {string} RIS entry
 */
export function generateRIS(work, s2Data) {
  const { venue, type: resolvedType } = resolveVenue(work, s2Data);
  const year = work.publication_year || new Date().getFullYear();

  let entry = 'TY  - ';
  entry += resolvedType === 'proceedings-article' ? 'CONF' : 'JOUR';
  entry += '\n';

  entry += `TI  - ${sanitizeRIS(work.title || '')}\n`;

  (work.authorships || []).forEach(a => {
    const name = a.author?.display_name || '';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 0) return;
    const surname = parts[parts.length - 1];
    const firstname = parts.slice(0, -1).join(' ');
    entry += `AU  - ${firstname ? `${surname}, ${firstname}` : surname}\n`;
  });

  entry += `PY  - ${year}\n`;

  if (venue) entry += `T2  - ${sanitizeRIS(venue)}\n`;

  const doi = resolveDoi(work, s2Data);
  if (doi) entry += `DO  - ${doi}\n`;

  if (work.biblio?.volume) entry += `VL  - ${work.biblio.volume}\n`;
  if (work.biblio?.issue) entry += `IS  - ${work.biblio.issue}\n`;
  if (work.biblio?.first_page) entry += `SP  - ${work.biblio.first_page}\n`;
  if (work.biblio?.last_page) entry += `EP  - ${work.biblio.last_page}\n`;

  const url = work.doi || work.open_access?.oa_url || '';
  if (url) entry += `UR  - ${url}\n`;

  entry += 'ER  - \n';
  return entry;
}

/**
 * Sanitize string for BibTeX (escape special characters)
 */
function sanitize(str) {
  if (!str) return '';
  return str
    .replace(/[{}]/g, '')
    .replace(/\$/g, '\\$')
    .replace(/#/g, '\\#')
    .replace(/%/g, '\\%')
    .replace(/&/g, '\\&')
    .trim();
}

/**
 * Sanitize string for RIS (remove newlines)
 */
function sanitizeRIS(str) {
  if (!str) return '';
  return str.replace(/\n/g, ' ').replace(/\r/g, '').trim();
}

/**
 * Generate a Zotero-compatible payload for the /connector/saveItems endpoint
 * Enriches with S2 data: better venue/conference, DOI, citation count
 * @param {Object} work - OpenAlex work object
 * @param {Object} [s2Data] - Semantic Scholar data (optional)
 * @returns {Object} Zotero save payload
 */
export function generateZoteroPayload(work, s2Data) {
  const typeMap = {
    'journal-article': 'journalArticle',
    'proceedings-article': 'conferencePaper',
    'posted-content': 'preprint',
    'preprint': 'preprint',
    'article': 'journalArticle',
    'book-chapter': 'bookSection',
    'book': 'book',
    'dissertation': 'thesis',
    'dataset': 'document',
    'report': 'report',
    'review': 'journalArticle',
    'editorial': 'journalArticle',
  };

  const { venue, type: resolvedType } = resolveVenue(work, s2Data);
  const doi = resolveDoi(work, s2Data);
  const itemType = typeMap[resolvedType] || 'journalArticle';
  const isConference = itemType === 'conferencePaper';
  const isPreprint = itemType === 'preprint';

  // Detect arXiv ID from locations or IDs
  const arxivId = extractArxivId(work);

  const item = {
    itemType,
    title: work.title || '',
    creators: (work.authorships || []).map(a => {
      const parts = (a.author?.display_name || '').trim().split(/\s+/);
      return {
        firstName: parts.slice(0, -1).join(' '),
        lastName: parts[parts.length - 1] || '',
        creatorType: 'author',
      };
    }),
    date: String(work.publication_year || ''),
    DOI: doi || (arxivId ? `10.48550/arXiv.${arxivId}` : ''),
    url: work.doi || work.open_access?.oa_url || '',
    volume: work.biblio?.volume || '',
    issue: work.biblio?.issue || '',
    pages: work.biblio?.first_page
      ? (work.biblio.last_page
        ? `${work.biblio.first_page}-${work.biblio.last_page}`
        : work.biblio.first_page)
      : '',
  };

  // Publisher — follows Zotero translator conventions
  // For preprints: "arXiv". For published: host org from OpenAlex (e.g., "IEEE", "ACM")
  if (isPreprint && arxivId) {
    item.publisher = 'arXiv';
    item.number = `arXiv:${arxivId}`;
    item.archiveID = `arXiv:${arxivId}`;
    item.url = `https://arxiv.org/abs/${arxivId}`;
  } else {
    const publisher = work.primary_location?.source?.host_organization_name || '';
    if (publisher) item.publisher = publisher;
  }

  // Venue — set in correct Zotero field based on item type
  if (isConference && venue) {
    item.conferenceName = venue;
    item.proceedingsTitle = venue;
  } else if (venue && !isPreprint) {
    item.publicationTitle = venue;
  } else if (isPreprint && venue) {
    // Preprint published at a conference — note it in extra
    item.publicationTitle = venue;
  }

  // Extra field — arXiv ID, citations, S2 link
  const extraParts = [];
  if (arxivId) {
    extraParts.push(`arXiv:${arxivId}`);
  }
  if (s2Data?.citationCount > 0) {
    extraParts.push(`Citations: ${s2Data.citationCount} (Semantic Scholar)`);
  }
  if (s2Data?.url) {
    extraParts.push(`Semantic Scholar: ${s2Data.url}`);
  }
  if (extraParts.length > 0) {
    item.extra = extraParts.join('\n');
  }

  return { items: [item] };
}

/**
 * Extract arXiv ID from OpenAlex work locations or IDs
 */
function extractArxivId(work) {
  // Check locations for arxiv.org URLs
  for (const loc of (work.locations || [])) {
    const url = loc.landing_page_url || '';
    const m = url.match(/arxiv\.org\/abs\/(\d{4}\.\d{4,5})/i);
    if (m) return m[1];
  }
  // Check external IDs
  const arxivExt = work.ids?.arxiv || '';
  if (arxivExt) {
    const m = arxivExt.match(/(\d{4}\.\d{4,5})/);
    if (m) return m[1];
  }
  return null;
}
