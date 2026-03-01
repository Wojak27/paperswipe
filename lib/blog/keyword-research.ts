import { normalizeKeyword } from './seo-utils';

export interface KeywordSuggestion {
  keyword: string;
  normalizedKeyword: string;
  source: 'autocomplete' | 'manual';
  seedKeyword: string;
  priorityScore: number;
}

// Seed keywords relevant to PaperSwipe's domain
const SEED_KEYWORDS = [
  'arxiv papers',
  'research paper how to',
  'academic writing',
  'literature review',
  'machine learning papers',
  'how to read research papers',
  'paper discovery tool',
  'academic paper summary',
  'research methodology',
  'scientific writing tips',
  'bioRxiv papers',
  'AI research papers',
  'citation management',
  'systematic review',
  'research paper analysis',
];

// Domain-relevant terms for scoring relevance
const DOMAIN_TERMS = new Set([
  'paper', 'papers', 'research', 'academic', 'arxiv', 'biorxiv', 'medrxiv',
  'science', 'scientific', 'study', 'studies', 'journal', 'citation',
  'review', 'methodology', 'analysis', 'machine', 'learning', 'ai',
  'writing', 'abstract', 'thesis', 'dissertation', 'phd', 'scholar',
  'literature', 'discover', 'read', 'summary', 'tool', 'preprint',
]);

/** Fetch autocomplete suggestions from Google for a single query. */
async function fetchAutocompleteSuggestions(query: string): Promise<string[]> {
  try {
    const url = `https://suggestqueries.google.com/complete/search?client=firefox&q=${encodeURIComponent(query)}`;
    const response = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
    });

    if (!response.ok) return [];
    const data = await response.json();
    // Response format: [query, [suggestions]]
    return Array.isArray(data[1]) ? data[1] : [];
  } catch {
    return [];
  }
}

/** Score a keyword's relevance to PaperSwipe's domain. */
function scoreKeyword(keyword: string): number {
  const words = keyword.toLowerCase().split(/\s+/);

  // Relevance: how many domain-relevant terms appear
  const relevantCount = words.filter((w) => DOMAIN_TERMS.has(w)).length;
  const relevance = Math.min(1, relevantCount / 3); // Cap at 1

  // Long-tail bonus: longer phrases are less competitive
  const longTailBonus = Math.min(1, (words.length - 2) / 4); // 2 words = 0, 6+ words = 1

  // Freshness: all new keywords get a small freshness boost
  const freshness = 0.5;

  return relevance * 0.5 + longTailBonus * 0.3 + freshness * 0.2;
}

/** Discover keywords using Google Autocomplete with alphabet expansion. */
export async function discoverKeywords(): Promise<KeywordSuggestion[]> {
  const seen = new Set<string>();
  const suggestions: KeywordSuggestion[] = [];
  const alphabet = 'abcdefghijklmnopqrstuvwxyz'.split('');

  for (const seed of SEED_KEYWORDS) {
    // Base query
    const baseSuggestions = await fetchAutocompleteSuggestions(seed);
    for (const kw of baseSuggestions) {
      const normalized = normalizeKeyword(kw);
      if (!normalized || seen.has(normalized)) continue;
      seen.add(normalized);
      suggestions.push({
        keyword: kw,
        normalizedKeyword: normalized,
        source: 'autocomplete',
        seedKeyword: seed,
        priorityScore: scoreKeyword(kw),
      });
    }

    // Alphabet expansion (seed + " a", seed + " b", etc.)
    // Process a few letters at a time to stay within timeout
    for (const letter of alphabet.slice(0, 10)) {
      const expanded = await fetchAutocompleteSuggestions(`${seed} ${letter}`);
      for (const kw of expanded) {
        const normalized = normalizeKeyword(kw);
        if (!normalized || seen.has(normalized)) continue;
        seen.add(normalized);
        suggestions.push({
          keyword: kw,
          normalizedKeyword: normalized,
          source: 'autocomplete',
          seedKeyword: seed,
          priorityScore: scoreKeyword(kw),
        });
      }
    }

    // Small delay between seeds to be polite
    await new Promise((r) => setTimeout(r, 200));
  }

  // Sort by priority score descending
  suggestions.sort((a, b) => b.priorityScore - a.priorityScore);

  return suggestions;
}
