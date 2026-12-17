/**
 * Citation formatting utilities for BibTeX and RIS export
 * Supports Zotero and Mendeley import
 */

export interface CitablePaper {
  id: string;
  title: string;
  authors: string[];
  published_at: string;
  abs_url: string;
  pdf_url?: string;
  abstract?: string;
  categories?: string[];
  venue?: string;
  year?: number;
  citation_count?: number;
  semantic_scholar_id?: string;
  doi?: string;
}

const BIBTEX_ESCAPES: Record<string, string> = {
  '\\': '\\textbackslash{}',
  $: '\\$',
  '#': '\\#',
  '%': '\\%',
  '&': '\\&',
  _: '\\_',
  '<': '\\textless{}',
  '>': '\\textgreater{}',
  '^': '\\textasciicircum{}',
  '~': '\\textasciitilde{}',
};

/**
 * Sanitize a string for use inside a BibTeX field value.
 * Braces are removed (so a value can never unbalance the entry) and LaTeX
 * special characters are escaped. Everything is escaped in a single pass:
 * escaping one character at a time re-escapes the backslashes that earlier
 * steps just added.
 */
export function sanitizeBibTeXString(str: string): string {
  if (!str) return '';

  return str
    .replace(/[{}]/g, '')
    .replace(/[\\$#%&_<>^~]/g, (ch) => BIBTEX_ESCAPES[ch])
    .trim();
}

/**
 * Sanitize RIS string by removing or escaping special characters
 */
export function sanitizeRISString(str: string): string {
  if (!str) return '';

  return str
    .replace(/\n/g, ' ') // Replace newlines with spaces
    .replace(/\r/g, '')
    .trim();
}

/**
 * Generate unique citation key from paper ID
 * Format: [year][arxiv_id] or [arxiv_id] if year unavailable
 */
export function generateCitationKey(paperId: string, year?: number): string {
  const cleanId = paperId.replace(/[^\w]/g, '_');

  if (year) {
    return `${year}_${cleanId}`.toLowerCase();
  }

  return cleanId.toLowerCase();
}

/**
 * Format authors for BibTeX (Last, First and Last, First and ...)
 */
export function formatAuthorsForBibTeX(authors: string[]): string {
  return toSurnameFirst(authors).join(' and ');
}

/**
 * "First Middle Last" -> "Last, First Middle". Blank names are dropped and
 * names that already contain a comma are assumed to be surname-first.
 */
function toSurnameFirst(authors: string[]): string[] {
  if (!authors || authors.length === 0) return [];

  const result: string[] = [];
  for (const raw of authors) {
    const author = (raw || '').trim();
    if (!author) continue;

    if (author.includes(',')) {
      result.push(author);
      continue;
    }

    // Assume last part is surname, rest is first name(s)
    const parts = author.split(/\s+/);
    const surname = parts[parts.length - 1];
    const firstname = parts.slice(0, -1).join(' ');
    result.push(firstname ? `${surname}, ${firstname}` : surname);
  }
  return result;
}

/**
 * Format authors for RIS (Lastname, Firstname;)
 */
export function formatAuthorsForRIS(authors: string[]): string[] {
  return toSurnameFirst(authors);
}

/**
 * Determine publication type from paper metadata
 * Returns 'inproceedings' for papers with venue, 'article' otherwise
 */
export function getPublicationType(paper: CitablePaper): 'inproceedings' | 'article' {
  return paper.venue ? 'inproceedings' : 'article';
}

/**
 * Extract the year from a published_at date string, or null if there is none.
 *
 * ISO dates are read textually: `new Date('2024-01-01').getFullYear()` is 2023
 * anywhere west of UTC, because date-only strings are parsed as UTC midnight.
 */
export function extractYear(publishedAt: string): number | null {
  if (!publishedAt) return null;

  const iso = /^\s*(\d{4})(?:-|$|\s)/.exec(publishedAt);
  if (iso) return Number(iso[1]);

  const year = new Date(publishedAt).getUTCFullYear();
  return Number.isNaN(year) ? null : year;
}

const MAX_ABSTRACT_LENGTH = 500;

/**
 * Generate BibTeX entry for a single paper
 */
export function generateBibTeX(paper: CitablePaper, citationKeyOverride?: string): string {
  const pubType = getPublicationType(paper);
  const year = paper.year || extractYear(paper.published_at);
  const citationKey = citationKeyOverride ?? generateCitationKey(paper.id, year ?? undefined);

  const authorStr = formatAuthorsForBibTeX(paper.authors);
  const title = sanitizeBibTeXString(paper.title);

  let entry = `@${pubType}{${citationKey},\n`;
  entry += `  title = {${title}},\n`;

  if (authorStr) {
    entry += `  author = {${authorStr}},\n`;
  }

  if (year) {
    entry += `  year = {${year}},\n`;
  }

  if (paper.venue) {
    const venue = sanitizeBibTeXString(paper.venue);
    entry += `  booktitle = {${venue}},\n`;
  }

  // arXiv specific fields
  const arxivMatch = paper.id.match(/(\d+\.\d+)/);
  if (arxivMatch) {
    entry += `  eprint = {${arxivMatch[1]}},\n`;
    entry += `  archivePrefix = {arXiv},\n`;

    if (paper.categories && paper.categories.length > 0) {
      entry += `  primaryClass = {${paper.categories[0]}},\n`;
    }
  }

  // DOI if available
  if (paper.doi) {
    entry += `  doi = {${sanitizeBibTeXString(paper.doi)}},\n`;
  }

  // URL
  entry += `  url = {${paper.abs_url}},\n`;

  // Optional abstract
  if (paper.abstract) {
    // Truncate long abstracts
    const truncated = paper.abstract.length > MAX_ABSTRACT_LENGTH;
    const abstract = sanitizeBibTeXString(paper.abstract.substring(0, MAX_ABSTRACT_LENGTH));
    entry += `  abstract = {${abstract}${truncated ? '...' : ''}},\n`;
  }

  entry += '}';

  return entry;
}

/**
 * Generate complete BibTeX file content
 */
export function generateBibTeXFile(papers: CitablePaper[], projectName?: string): string {
  let content = '';

  if (projectName) {
    content += `% BibTeX bibliography for "${sanitizeBibTeXString(projectName)}"\n`;
    content += `% Generated by PaperSwipe\n`;
    content += `% Date: ${new Date().toISOString()}\n\n`;
  }

  // BibTeX keys must be unique within a file; reference managers silently drop
  // (or overwrite with) later entries that reuse a key.
  const seenKeys = new Map<string, number>();
  content += papers
    .map(paper => {
      const year = paper.year || extractYear(paper.published_at);
      const baseKey = generateCitationKey(paper.id, year ?? undefined);
      const count = (seenKeys.get(baseKey) || 0) + 1;
      seenKeys.set(baseKey, count);
      return generateBibTeX(paper, count > 1 ? `${baseKey}_${count}` : baseKey);
    })
    .join('\n\n');

  return content;
}

/**
 * Generate RIS entry for a single paper
 */
export function generateRIS(paper: CitablePaper): string {
  const year = paper.year || extractYear(paper.published_at);
  const authors = formatAuthorsForRIS(paper.authors);

  let entry = 'TY  - ';

  if (paper.venue) {
    entry += 'CONF\n'; // Conference paper
  } else {
    entry += 'JOUR\n'; // Journal article
  }

  // Title
  entry += `TI  - ${sanitizeRISString(paper.title)}\n`;

  // Authors
  authors.forEach(author => {
    entry += `AU  - ${sanitizeRISString(author)}\n`;
  });

  // Year
  if (year) {
    entry += `PY  - ${year}\n`;
  }

  // Conference/Journal
  if (paper.venue) {
    entry += `T2  - ${sanitizeRISString(paper.venue)}\n`;
  }

  // Abstract
  if (paper.abstract) {
    entry += `AB  - ${sanitizeRISString(paper.abstract)}\n`;
  }

  // URL
  entry += `UR  - ${paper.abs_url}\n`;

  // DOI if available
  if (paper.doi) {
    entry += `DO  - ${sanitizeRISString(paper.doi)}\n`;
  }

  // arXiv ID
  const arxivMatch = paper.id.match(/(\d+\.\d+)/);
  if (arxivMatch) {
    entry += `ID  - arXiv:${arxivMatch[1]}\n`;
  }

  // Keywords (categories): RIS wants one keyword per KW line
  if (paper.categories && paper.categories.length > 0) {
    for (const category of paper.categories) {
      entry += `KW  - ${sanitizeRISString(category)}\n`;
    }
  }

  // Citation count, as a note. It has to come before ER, which ends the record.
  if (paper.citation_count !== undefined && paper.citation_count !== null) {
    entry += `N1  - ${paper.citation_count} citations\n`;
  }

  entry += 'ER  - \n';

  return entry;
}

/**
 * Generate complete RIS file content
 */
export function generateRISFile(papers: CitablePaper[], _projectName?: string): string {
  // RIS has no comment or file-header syntax: anything before the first "TY"
  // tag is a malformed record, so the file is just the records. The project
  // name is carried by the download's filename instead.
  return papers
    .map(paper => generateRIS(paper))
    .join('\n');
}

/**
 * Export papers to a formatted citation file
 * Returns the file content and appropriate MIME type
 */
export function exportCitations(
  papers: CitablePaper[],
  format: 'bibtex' | 'ris',
  projectName?: string
): { content: string; mimeType: string; filename: string } {
  const timestamp = new Date().toISOString().split('T')[0];
  const safeName = projectName ? projectName.replace(/[^a-z0-9]/gi, '_').toLowerCase() : 'papers';

  if (format === 'bibtex') {
    return {
      content: generateBibTeXFile(papers, projectName),
      mimeType: 'application/x-bibtex',
      filename: `${safeName}_${timestamp}.bib`,
    };
  } else {
    return {
      content: generateRISFile(papers, projectName),
      mimeType: 'application/x-research-info-systems',
      filename: `${safeName}_${timestamp}.ris`,
    };
  }
}
