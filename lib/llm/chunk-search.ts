export interface PageChunk {
  page: number;
  text: string;
}

interface ScoredChunk extends PageChunk {
  score: number;
}

const STOP_WORDS = new Set([
  "a", "an", "the", "is", "are", "was", "were", "be", "been", "being",
  "have", "has", "had", "do", "does", "did", "will", "would", "could",
  "should", "may", "might", "shall", "can", "need", "dare", "ought",
  "used", "to", "of", "in", "for", "on", "with", "at", "by", "from",
  "as", "into", "through", "during", "before", "after", "above", "below",
  "between", "out", "off", "over", "under", "again", "further", "then",
  "once", "here", "there", "when", "where", "why", "how", "all", "both",
  "each", "few", "more", "most", "other", "some", "such", "no", "nor",
  "not", "only", "own", "same", "so", "than", "too", "very", "just",
  "because", "but", "and", "or", "if", "while", "about", "that", "this",
  "these", "those", "it", "its", "they", "them", "their", "we", "our",
  "you", "your", "he", "she", "him", "her", "his", "i", "me", "my",
  "what", "which", "who", "whom",
]);

/**
 * Split PDF text (formatted with [Page N] markers) into page chunks.
 */
export function splitIntoPageChunks(pdfText: string): PageChunk[] {
  const chunks: PageChunk[] = [];
  const regex = /\[Page (\d+)\]\n/g;
  let match: RegExpExecArray | null;
  const markers: { page: number; index: number }[] = [];

  let firstMarkerStart = -1;
  while ((match = regex.exec(pdfText)) !== null) {
    if (firstMarkerStart === -1) firstMarkerStart = match.index;
    markers.push({ page: parseInt(match[1], 10), index: match.index + match[0].length });
  }

  // Text before the first marker (or all of it, when the extractor produced no
  // markers at all) still belongs to the paper; without this it was silently
  // dropped and unmarked PDFs became unsearchable.
  const preamble = (firstMarkerStart === -1 ? pdfText : pdfText.slice(0, firstMarkerStart)).trim();
  if (preamble) {
    chunks.push({ page: 1, text: preamble });
  }

  for (let i = 0; i < markers.length; i++) {
    const start = markers[i].index;
    const end = i + 1 < markers.length ? markers[i + 1].index - `[Page ${markers[i + 1].page}]\n`.length : pdfText.length;
    const text = pdfText.slice(start, end).trim();
    if (text) {
      chunks.push({ page: markers[i].page, text });
    }
  }

  return chunks;
}

/**
 * Tokenize text into lowercase terms, filtering stop words.
 */
function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 2 && !STOP_WORDS.has(t));
}

/**
 * Score a chunk against a query using term frequency overlap.
 * Returns a score between 0 and 1.
 */
function scoreChunk(chunk: PageChunk, queryTerms: string[]): number {
  if (queryTerms.length === 0) return 0;

  const chunkText = chunk.text.toLowerCase();
  const chunkTokens = tokenize(chunk.text);
  const chunkTermSet = new Set(chunkTokens);

  let score = 0;

  for (const term of queryTerms) {
    // Exact term match (weighted higher)
    if (chunkTermSet.has(term)) {
      score += 1;
    }
    // Substring match for partial/compound words (weighted lower)
    else if (chunkText.includes(term)) {
      score += 0.5;
    }
  }

  // Normalize by number of query terms
  return score / queryTerms.length;
}

/**
 * Search page chunks for content relevant to a query.
 * Returns the top-K most relevant chunks.
 * If `pages` is provided, returns those specific pages instead.
 */
export function searchChunks(
  chunks: PageChunk[],
  query: string,
  options?: { topK?: number; pages?: number[] }
): PageChunk[] {
  const topK = options?.topK ?? 5;
  const pages = options?.pages;

  // If specific pages requested, return those directly
  if (pages && pages.length > 0) {
    const pageSet = new Set(pages);
    return chunks.filter((c) => pageSet.has(c.page));
  }

  // Score and rank chunks by relevance
  const queryTerms = tokenize(query);
  if (queryTerms.length === 0) {
    // Fallback: return first few pages (abstract/intro)
    return chunks.slice(0, Math.min(topK, chunks.length));
  }

  const scored: ScoredChunk[] = chunks.map((chunk) => ({
    ...chunk,
    score: scoreChunk(chunk, queryTerms),
  }));

  // Sort by score descending, then by page number ascending for tie-breaking
  scored.sort((a, b) => b.score - a.score || a.page - b.page);

  // Return top-K chunks that have a non-zero score, falling back to first pages
  const relevant = scored.filter((c) => c.score > 0).slice(0, topK);
  if (relevant.length === 0) {
    return chunks.slice(0, Math.min(topK, chunks.length));
  }

  // Return in page order for readability
  relevant.sort((a, b) => a.page - b.page);
  return relevant.map(({ score, ...chunk }) => chunk);
}

/**
 * Format chunks back into text with page markers for LLM consumption.
 */
export function formatChunksForLLM(chunks: PageChunk[]): string {
  return chunks.map((c) => `[Page ${c.page}]\n${c.text}`).join("\n\n");
}
