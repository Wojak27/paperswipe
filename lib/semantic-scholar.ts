/**
 * Semantic Scholar Client-Side API
 *
 * Direct browser calls to S2's public API — no API key needed.
 * Rate limit: ~100 requests per 5 minutes without a key.
 * Docs: https://api.semanticscholar.org/api-docs/
 */

const S2_GRAPH = 'https://api.semanticscholar.org/graph/v1';
const S2_RECS = 'https://api.semanticscholar.org/recommendations/v1';

// Per-endpoint 429 cooldown timestamps
const rateLimitUntil: Record<string, number> = {};
const COOLDOWN_MS = 5 * 60 * 1000; // 5 min

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface S2Paper {
  paperId: string;
  title: string;
  year: number | null;
  citationCount: number;
  venue: string | null;
  venueShort: string | null;
  venueType: string | null;
  externalIds: Record<string, string>;
  url: string;
  abstract?: string | null;
  authors?: S2Author[];
  tldr?: { text: string } | null;
}

export interface S2Author {
  authorId: string;
  name: string;
  paperCount?: number;
  citationCount?: number;
  hIndex?: number;
  url?: string;
}

export interface S2Recommendation {
  paperId: string;
  title: string;
  year: number | null;
  citationCount: number;
  authors: { authorId: string; name: string }[];
  externalIds: Record<string, string>;
  url: string;
  abstract?: string | null;
}

export class S2RateLimitError extends Error {
  constructor() {
    super('S2_RATE_LIMITED');
    this.name = 'S2RateLimitError';
  }
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

async function s2Fetch(url: string, endpoint: string): Promise<any | null> {
  if (Date.now() < (rateLimitUntil[endpoint] || 0)) {
    throw new S2RateLimitError();
  }

  const res = await fetch(url);

  if (res.status === 404) return null;
  if (res.status === 429) {
    rateLimitUntil[endpoint] = Date.now() + COOLDOWN_MS;
    throw new S2RateLimitError();
  }
  if (!res.ok) return null;

  return res.json();
}

function toS2Paper(raw: any): S2Paper | null {
  if (!raw?.paperId) return null;
  return {
    paperId: raw.paperId,
    title: raw.title ?? '',
    year: raw.year ?? null,
    citationCount: raw.citationCount ?? 0,
    venue: raw.publicationVenue?.name ?? null,
    venueShort: raw.venue ?? null,
    venueType: raw.publicationVenue?.type ?? null,
    externalIds: raw.externalIds ?? {},
    url: `https://www.semanticscholar.org/paper/${raw.paperId}`,
    abstract: raw.abstract ?? null,
    authors: raw.authors?.map((a: any) => ({
      authorId: a.authorId,
      name: a.name,
    })),
    tldr: raw.tldr ?? null,
  };
}

// ---------------------------------------------------------------------------
// Paper ID resolution
// ---------------------------------------------------------------------------

export type PaperIdType = 'arxiv' | 'doi' | 'pmid' | 'pmcid' | 'corpusid';

/** Build a Semantic Scholar paper identifier string. */
export function buildS2Id(type: PaperIdType, id: string): string {
  switch (type) {
    case 'arxiv':
      return `ARXIV:${id.replace(/v\d+$/, '')}`;
    case 'doi':
      return `DOI:${id.replace(/^https?:\/\/doi\.org\//, '')}`;
    case 'pmid':
      return `PMID:${id}`;
    case 'pmcid':
      return `PMCID:${id}`;
    case 'corpusid':
      return `CorpusId:${id}`;
  }
}

/**
 * Try to extract an S2-compatible paper ID from an OpenAlex-style paper object.
 * Checks DOI, then arXiv, then PMID, then PMCID.
 */
export function extractS2IdFromPaper(paper: {
  doi?: string | null;
  ids?: { doi?: string; pmid?: string; pmcid?: string };
  locations?: { source?: { type?: string }; landing_page_url?: string }[];
  primary_location?: { source?: { type?: string }; landing_page_url?: string } | null;
}): string | null {
  // DOI
  const doi = paper.doi || paper.ids?.doi;
  if (doi) {
    const clean = doi.replace(/^https?:\/\/doi\.org\//, '');
    if (clean) return buildS2Id('doi', clean);
  }

  // arXiv — check locations for arxiv source or URL pattern
  const allLocations = [
    ...(paper.primary_location ? [paper.primary_location] : []),
    ...(paper.locations || []),
  ];
  for (const loc of allLocations) {
    const url = loc.landing_page_url || '';
    const match = url.match(/arxiv\.org\/abs\/(\d{4}\.\d{4,5})/);
    if (match) return buildS2Id('arxiv', match[1]);
  }

  // PMID / PMCID
  if (paper.ids?.pmid) return buildS2Id('pmid', paper.ids.pmid.replace(/^https?:\/\/pubmed\.ncbi\.nlm\.nih\.gov\//, ''));
  if (paper.ids?.pmcid) return buildS2Id('pmcid', paper.ids.pmcid.replace(/^https?:\/\/www\.ncbi\.nlm\.nih\.gov\/pmc\/articles\//, ''));

  return null;
}

// ---------------------------------------------------------------------------
// Paper lookup
// ---------------------------------------------------------------------------

const PAPER_FIELDS = 'citationCount,venue,publicationVenue,externalIds,year,title,abstract,authors,tldr';

/** Fetch a single paper by S2 identifier (e.g. "DOI:10.1234/foo"). */
export async function lookupPaper(s2Id: string, fields = PAPER_FIELDS): Promise<S2Paper | null> {
  const url = `${S2_GRAPH}/paper/${encodeURIComponent(s2Id)}?fields=${fields}`;
  const raw = await s2Fetch(url, 'paper');
  return raw ? toS2Paper(raw) : null;
}

/** Search for a paper by title (best match). */
export async function matchByTitle(title: string, fields = PAPER_FIELDS): Promise<S2Paper | null> {
  if (!title || title.length < 5) return null;
  const url = `${S2_GRAPH}/paper/search/match?query=${encodeURIComponent(title)}&fields=${fields}`;
  const raw = await s2Fetch(url, 'search');
  if (!raw) return null;
  const paper = raw.data?.[0] ?? raw;
  return toS2Paper(paper);
}

/**
 * Convenience: look up a paper from an OpenAlex-style object.
 * Tries ID-based lookup first, falls back to title match.
 */
export async function lookupFromOpenAlex(paper: {
  doi?: string | null;
  ids?: { doi?: string; pmid?: string; pmcid?: string };
  locations?: any[];
  primary_location?: any;
  title?: string;
}): Promise<S2Paper | null> {
  const s2Id = extractS2IdFromPaper(paper);

  if (s2Id) {
    try {
      const result = await lookupPaper(s2Id);
      if (result) return result;
    } catch (e) {
      if (e instanceof S2RateLimitError) throw e;
    }
  }

  // Fallback: title match
  if (paper.title) {
    return matchByTitle(paper.title);
  }

  return null;
}

// ---------------------------------------------------------------------------
// Recommendations
// ---------------------------------------------------------------------------

const REC_FIELDS = 'title,year,citationCount,authors,externalIds,abstract';

/** Get recommended papers for a given S2 paper ID. */
export async function getRecommendations(
  s2PaperId: string,
  limit = 10,
  fields = REC_FIELDS
): Promise<S2Recommendation[]> {
  const url = `${S2_RECS}/papers/forpaper/${encodeURIComponent(s2PaperId)}?fields=${fields}&limit=${limit}`;
  const raw = await s2Fetch(url, 'recommendations');
  if (!raw?.recommendedPapers) return [];

  return raw.recommendedPapers.map((p: any) => ({
    paperId: p.paperId,
    title: p.title ?? '',
    year: p.year ?? null,
    citationCount: p.citationCount ?? 0,
    authors: (p.authors ?? []).map((a: any) => ({ authorId: a.authorId, name: a.name })),
    externalIds: p.externalIds ?? {},
    url: `https://www.semanticscholar.org/paper/${p.paperId}`,
    abstract: p.abstract ?? null,
  }));
}

// ---------------------------------------------------------------------------
// Author search
// ---------------------------------------------------------------------------

/** Search for authors by name. */
export async function searchAuthors(
  query: string,
  limit = 10
): Promise<S2Author[]> {
  if (!query || query.trim().length < 2) return [];

  const url = `${S2_GRAPH}/author/search?query=${encodeURIComponent(query)}&limit=${limit}`;
  const raw = await s2Fetch(url, 'author');
  if (!raw?.data) return [];

  return raw.data.map((a: any) => ({
    authorId: a.authorId,
    name: a.name,
    paperCount: a.paperCount,
    citationCount: a.citationCount,
    hIndex: a.hIndex,
    url: `https://www.semanticscholar.org/author/${a.authorId}`,
  }));
}

/** Get an author's details and optionally their papers. */
export async function getAuthor(
  authorId: string,
  includePapers = false
): Promise<(S2Author & { papers?: S2Paper[] }) | null> {
  const fields = 'name,paperCount,citationCount,hIndex'
    + (includePapers ? ',papers.title,papers.year,papers.citationCount,papers.externalIds,papers.venue' : '');

  const url = `${S2_GRAPH}/author/${encodeURIComponent(authorId)}?fields=${fields}`;
  const raw = await s2Fetch(url, 'author');
  if (!raw?.authorId) return null;

  return {
    authorId: raw.authorId,
    name: raw.name,
    paperCount: raw.paperCount,
    citationCount: raw.citationCount,
    hIndex: raw.hIndex,
    url: `https://www.semanticscholar.org/author/${raw.authorId}`,
    papers: raw.papers?.map((p: any) => toS2Paper(p)).filter(Boolean) as S2Paper[] | undefined,
  };
}

// ---------------------------------------------------------------------------
// Utility
// ---------------------------------------------------------------------------

/** Check if a specific endpoint is currently rate-limited. */
export function isRateLimited(endpoint = 'paper'): boolean {
  return Date.now() < (rateLimitUntil[endpoint] || 0);
}

/** Get remaining cooldown in ms for an endpoint (0 if not limited). */
export function getRateLimitRemaining(endpoint = 'paper'): number {
  return Math.max(0, (rateLimitUntil[endpoint] || 0) - Date.now());
}
