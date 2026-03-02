import type { SupabaseClient } from '@supabase/supabase-js';
import { normalizeKeyword } from './seo-utils';

export interface KeywordSuggestion {
  keyword: string;
  normalizedKeyword: string;
  source: 'autocomplete' | 'manual' | 'user_deck';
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

/**
 * Discover keywords from real user deck queries.
 * Reads all decks (service-role access), extracts user-typed keyword strings,
 * and ranks by frequency. These represent actual researcher intent.
 */
export async function discoverFromUserDecks(
  supabase: SupabaseClient,
): Promise<KeywordSuggestion[]> {
  try {
    // Fetch all deck queries — each row has a `queries` JSONB array of
    // { keywords: string[], authors: string[], topics: string[], ... }
    const { data: decks, error } = await supabase
      .from('decks')
      .select('queries')
      .order('created_at', { ascending: false })
      .limit(500); // last 500 decks is plenty

    if (error || !decks) {
      console.warn('[KeywordResearch] Could not read decks:', error?.message);
      return [];
    }

    // Count keyword term frequency across all decks
    const freq = new Map<string, number>();

    for (const row of decks) {
      const queriesArr: { keywords?: string[] }[] = Array.isArray(row.queries)
        ? row.queries
        : [];
      for (const q of queriesArr) {
        for (const kw of q.keywords ?? []) {
          if (!kw || kw.trim().length < 3) continue;
          const normalized = normalizeKeyword(kw);
          if (!normalized) continue;
          freq.set(normalized, (freq.get(normalized) ?? 0) + 1);
        }
      }
    }

    if (freq.size === 0) return [];

    const maxFreq = Math.max(...freq.values());

    const suggestions: KeywordSuggestion[] = [];
    for (const [normalized, count] of freq.entries()) {
      // Popularity score: how often this term was searched
      const popularity = count / maxFreq;
      // Long-tail bonus (same as autocomplete scorer)
      const words = normalized.split(/\s+/);
      const longTailBonus = Math.min(1, (words.length - 2) / 4);
      // User deck terms are inherently high-intent — give them a base 0.7
      const score = 0.7 + popularity * 0.2 + longTailBonus * 0.1;

      suggestions.push({
        keyword: normalized, // already clean text
        normalizedKeyword: normalized,
        source: 'user_deck',
        seedKeyword: normalized,
        priorityScore: Math.min(1, score),
      });
    }

    // Sort by priority descending
    suggestions.sort((a, b) => b.priorityScore - a.priorityScore);

    console.log(`[KeywordResearch] Found ${suggestions.length} unique keywords from user decks`);

    return suggestions;
  } catch (err) {
    console.warn('[KeywordResearch] discoverFromUserDecks error:', err);
    return [];
  }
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
