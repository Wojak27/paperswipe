import { DBPaper } from './papers';

/**
 * Simple stopwords for English
 */
const STOPWORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from',
  'has', 'he', 'in', 'is', 'it', 'its', 'of', 'on', 'that', 'the',
  'to', 'was', 'will', 'with', 'we', 'this', 'these', 'those',
]);

/**
 * Build vocabulary from seed papers
 */
export function buildSeedVocabulary(seedPapers: DBPaper[]): Map<string, number> {
  const vocab = new Map<string, number>();

  for (const paper of seedPapers) {
    const text = `${paper.title} ${paper.abstract}`.toLowerCase();
    const tokens = tokenize(text);

    for (const token of tokens) {
      if (!STOPWORDS.has(token) && token.length > 2) {
        vocab.set(token, (vocab.get(token) || 0) + 1);
      }
    }
  }

  return vocab;
}

/**
 * Tokenize text into words
 */
function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(t => t.length > 0);
}

/**
 * Calculate TF (term frequency) for a token in text
 */
function calculateTF(token: string, text: string): number {
  const tokens = tokenize(text);
  const count = tokens.filter(t => t === token).length;
  return tokens.length > 0 ? count / tokens.length : 0;
}

/**
 * Extract authors from paper
 */
function extractAuthors(paper: DBPaper): Set<string> {
  return new Set(paper.authorships.map(a => a.author.display_name.toLowerCase()));
}

/**
 * Score a candidate paper against seed papers
 */
export function scorePaper(
  candidate: DBPaper,
  seedPapers: DBPaper[],
  vocab: Map<string, number>
): number {
  const candidateText = `${candidate.title} ${candidate.abstract}`.toLowerCase();

  // 1. Overlap score: sum of TF for vocab terms
  let overlapScore = 0;
  for (const [token, seedFreq] of vocab.entries()) {
    const tf = calculateTF(token, candidateText);
    overlapScore += tf * Math.log(1 + seedFreq);
  }

  // 2. Author boost: +2 for each matching author
  const candidateAuthors = extractAuthors(candidate);
  const seedAuthors = new Set<string>();
  for (const seed of seedPapers) {
    for (const authorship of seed.authorships) {
      seedAuthors.add(authorship.author.display_name.toLowerCase());
    }
  }
  const authorMatches = Array.from(candidateAuthors).filter(a => seedAuthors.has(a)).length;
  const authorBoost = authorMatches * 2;

  // 3. Category boost: +1 if primary category overlaps
  const candidatePrimaryCat = candidate.topics[0];
  const seedCategories = new Set(seedPapers.flatMap(s => s.topics));
  const catBoost = seedCategories.has(candidatePrimaryCat) ? 1 : 0;

  // 4. Recency boost: newer papers get slight preference
  const daysSincePublished = getDaysSince(candidate.publication_date);
  const recencyBoost = 1 + 1 / (1 + daysSincePublished);

  // Combine scores
  const finalScore = (overlapScore + authorBoost + catBoost) * recencyBoost;

  return finalScore;
}

/**
 * Get days since a date
 */
function getDaysSince(dateStr: string): number {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

/**
 * Rank candidate papers by relevance to seed papers
 */
export function rankBySeeds(
  seedPapers: DBPaper[],
  candidates: DBPaper[]
): DBPaper[] {
  if (seedPapers.length === 0) {
    // No seeds: just sort by recency
    return candidates.sort((a, b) => {
      return new Date(b.publication_date).getTime() - new Date(a.publication_date).getTime();
    });
  }

  const vocab = buildSeedVocabulary(seedPapers);

  // Score and sort
  const scored = candidates.map(candidate => ({
    paper: candidate,
    score: scorePaper(candidate, seedPapers, vocab),
  }));

  scored.sort((a, b) => b.score - a.score);

  return scored.map(s => s.paper);
}

/**
 * Deduplicate papers by base ID (keep first occurrence)
 */
export function deduplicatePapers(papers: DBPaper[]): DBPaper[] {
  const seen = new Set<string>();
  const result: DBPaper[] = [];

  for (const paper of papers) {
    if (!seen.has(paper.id)) {
      seen.add(paper.id);
      result.push(paper);
    }
  }

  return result;
}
