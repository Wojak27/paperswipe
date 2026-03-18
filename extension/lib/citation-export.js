// Citation export utilities for the extension popup
// Generates BibTeX and RIS from OpenAlex work objects

/**
 * Generate BibTeX entry from an OpenAlex work object
 * @param {Object} work - OpenAlex work object
 * @returns {string} BibTeX entry
 */
export function generateBibTeX(work) {
  const year = work.publication_year || new Date().getFullYear();
  const firstAuthor = work.authorships?.[0]?.author?.display_name || 'unknown';
  const lastName = firstAuthor.split(/\s+/).pop().toLowerCase().replace(/[^a-z]/g, '');
  const citationKey = `${lastName}${year}`;

  // Determine entry type
  const type = work.type === 'proceedings-article' ? 'inproceedings' : 'article';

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

  const doi = work.doi?.replace(/^https?:\/\/doi\.org\//, '') || '';

  let entry = `@${type}{${citationKey},\n`;
  entry += `  title = {${sanitize(work.title || '')}},\n`;
  if (authors) entry += `  author = {${authors}},\n`;
  entry += `  year = {${year}},\n`;

  const venue = work.primary_location?.source?.display_name;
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
 * Generate RIS entry from an OpenAlex work object
 * @param {Object} work - OpenAlex work object
 * @returns {string} RIS entry
 */
export function generateRIS(work) {
  const year = work.publication_year || new Date().getFullYear();

  let entry = 'TY  - ';
  entry += work.type === 'proceedings-article' ? 'CONF' : 'JOUR';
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

  const venue = work.primary_location?.source?.display_name;
  if (venue) entry += `T2  - ${sanitizeRIS(venue)}\n`;

  const doi = work.doi?.replace(/^https?:\/\/doi\.org\//, '');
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
 * @param {Object} work - OpenAlex work object
 * @returns {Object} Zotero save payload
 */
export function generateZoteroPayload(work) {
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

  const doi = work.doi?.replace(/^https?:\/\/doi\.org\//, '') || '';

  return {
    items: [{
      itemType: typeMap[work.type] || 'journalArticle',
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
      DOI: doi,
      url: work.doi || work.open_access?.oa_url || '',
      publicationTitle: work.primary_location?.source?.display_name || '',
      volume: work.biblio?.volume || '',
      issue: work.biblio?.issue || '',
      pages: work.biblio?.first_page
        ? (work.biblio.last_page
          ? `${work.biblio.first_page}-${work.biblio.last_page}`
          : work.biblio.first_page)
        : '',
    }],
  };
}
