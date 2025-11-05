/**
 * Ranking algorithms for different feed modes
 */

export interface PaperWithStats {
  id: string;
  title: string;
  abstract?: string;
  authors: string[];
  categories: string[];
  published_at: string;
  hot_count?: number;
  bookmark_count?: number;
  skip_count?: number;
  last_hot_at?: string;
  popularity_score?: number;
}

export interface RankedPaper extends PaperWithStats {
  score: number;
}

/**
 * NEW MODE: Time-decay popularity ranking
 * - Papers from last 24-48h
 * - Score = hot_count * recency_decay + bookmark_count * 0.5 * recency_decay
 * - Recency decay = exp(-days_since_last_hot / 2)
 */
export function rankNewMode(papers: PaperWithStats[]): RankedPaper[] {
  const now = Date.now();

  return papers
    .map(paper => {
      const hotCount = paper.hot_count || 0;
      const bookmarkCount = paper.bookmark_count || 0;

      // Calculate days since last hot interaction
      const lastHotDays = paper.last_hot_at
        ? (now - new Date(paper.last_hot_at).getTime()) / (1000 * 60 * 60 * 24)
        : 999;

      // Exponential decay: recent interactions weighted heavily
      const recencyDecay = Math.exp(-lastHotDays / 2);

      // Score: hot swipes worth 2x bookmarks
      const score = (hotCount * 2 + bookmarkCount) * recencyDecay;

      return { ...paper, score };
    })
    .sort((a, b) => {
      // Primary: score DESC
      if (Math.abs(a.score - b.score) > 0.01) {
        return b.score - a.score;
      }
      // Tie-break: published_at DESC (newer first)
      return new Date(b.published_at).getTime() - new Date(a.published_at).getTime();
    });
}

/**
 * RELEVANT MODE: Text-based + metadata ranking
 * - Papers from last 14-30 days
 * - Score = ts_rank * 10 + category_boost + author_boost
 * - Recency multiplier applied
 */
export function rankRelevantMode(
  papers: PaperWithStats[],
  userCategories: string[],
  userAuthors: string[],
  tsRanks: Map<string, number> // From Postgres ts_rank
): RankedPaper[] {
  const now = Date.now();

  return papers
    .map(paper => {
      const daysSincePublished = (now - new Date(paper.published_at).getTime()) / (1000 * 60 * 60 * 24);

      // Text similarity from Postgres (0-1 range typically)
      const tsScore = tsRanks.get(paper.id) || 0;

      // Category overlap boost (+2 for primary category match)
      const categoryBoost = paper.categories.some(cat => userCategories.includes(cat)) ? 2 : 0;

      // Author overlap boost (+1 per matching author)
      const authorBoost = paper.authors.filter(auth => userAuthors.includes(auth)).length;

      // Recency multiplier (newer papers get slight boost, but not dominant)
      const recencyMult = 1 + 0.2 * (1 - Math.min(daysSincePublished, 30) / 30);

      const score = (tsScore * 10 + categoryBoost + authorBoost) * recencyMult;

      return { ...paper, score };
    })
    .sort((a, b) => b.score - a.score);
}

/**
 * SMART MODE: Vector similarity ranking
 * Papers are pre-ranked by cosine similarity from vector search
 * This function just adds metadata boosts on top
 */
export function rankSmartMode(
  papers: PaperWithStats[],
  vectorScores: Map<string, number>, // Similarity scores from vector search
  userCategories: string[]
): RankedPaper[] {
  return papers
    .map(paper => {
      const vectorScore = vectorScores.get(paper.id) || 0;

      // Small category boost (but vector similarity is primary signal)
      const categoryBoost = paper.categories.some(cat => userCategories.includes(cat)) ? 0.5 : 0;

      const score = vectorScore * 10 + categoryBoost;

      return { ...paper, score };
    })
    .sort((a, b) => b.score - a.score);
}

/**
 * Interleave exploration papers into ranked list
 * @param rankedPapers Main ranked papers
 * @param explorationPapers Papers to inject for exploration
 * @param explorationRate Fraction of results to dedicate to exploration (0-1)
 */
export function interleaveExploration(
  rankedPapers: RankedPaper[],
  explorationPapers: RankedPaper[],
  explorationRate: number = 0.15
): Array<RankedPaper & { isExploration?: boolean }> {
  const targetExplorationCount = Math.floor(rankedPapers.length * explorationRate);
  const actualExplorationCount = Math.min(targetExplorationCount, explorationPapers.length);

  if (actualExplorationCount === 0) {
    return rankedPapers;
  }

  // Evenly distribute exploration papers throughout the list
  const interval = Math.floor(rankedPapers.length / actualExplorationCount);
  const result: Array<RankedPaper & { isExploration?: boolean }> = [...rankedPapers];

  for (let i = 0; i < actualExplorationCount; i++) {
    const insertIndex = (i + 1) * interval - Math.floor(interval / 2);
    const explorationPaper = { ...explorationPapers[i], isExploration: true };

    if (insertIndex < result.length) {
      result.splice(insertIndex, 0, explorationPaper);
    } else {
      result.push(explorationPaper);
    }
  }

  return result;
}
