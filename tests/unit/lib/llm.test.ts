import { describe, it, expect } from 'vitest';
import { splitIntoPageChunks, searchChunks, formatChunksForLLM } from '@/lib/llm/chunk-search';
import { estimateTokens, estimateMessagesTokens, contextUsagePercent, MAX_CONTEXT_TOKENS } from '@/lib/llm/token-estimate';

const PDF = [
  '[Page 1]\nAbstract. We study transformer attention for translation.',
  '[Page 2]\nRelated work on recurrent networks and convolution.',
  '[Page 3]\nOur self-attention mechanism scales quadratically.',
  '[Page 4]\n   ',
  '[Page 5]\nResults: BLEU improves on translation benchmarks.',
].join('\n\n');

describe('splitIntoPageChunks', () => {
  it('splits on page markers and drops empty pages', () => {
    const chunks = splitIntoPageChunks(PDF);
    expect(chunks.map((c) => c.page)).toEqual([1, 2, 3, 5]);
    expect(chunks[0].text).toBe('Abstract. We study transformer attention for translation.');
    expect(chunks[3].text).toBe('Results: BLEU improves on translation benchmarks.');
  });

  it('treats text without page markers as a single page instead of losing it', () => {
    // Regression: unmarked text produced no chunks, so the paper-search tool
    // answered "No relevant content found" for every question.
    expect(splitIntoPageChunks('Plain extracted text.')).toEqual([{ page: 1, text: 'Plain extracted text.' }]);
  });

  it('keeps text that precedes the first marker', () => {
    const chunks = splitIntoPageChunks('Title page text\n[Page 2]\nBody');
    expect(chunks).toEqual([
      { page: 1, text: 'Title page text' },
      { page: 2, text: 'Body' },
    ]);
  });

  it('returns nothing for empty input', () => {
    expect(splitIntoPageChunks('')).toEqual([]);
    expect(splitIntoPageChunks('   \n ')).toEqual([]);
  });
});

describe('searchChunks', () => {
  const chunks = splitIntoPageChunks(PDF);

  it('returns the pages that match the query, in page order', () => {
    expect(searchChunks(chunks, 'translation').map((c) => c.page)).toEqual([1, 5]);
  });

  it('ranks by how many query terms match and honours topK', () => {
    const top = searchChunks(chunks, 'transformer attention translation', { topK: 1 });
    expect(top.map((c) => c.page)).toEqual([1]);
  });

  it('matches partial words at half weight', () => {
    // "attention" is a whole word on page 1 but only part of "self-attention" on page 3.
    expect(searchChunks(chunks, 'attention', { topK: 1 }).map((c) => c.page)).toEqual([1]);
    expect(searchChunks(chunks, 'attention').map((c) => c.page)).toEqual([1, 3]);
  });

  it('returns exactly the requested pages when pages are given', () => {
    expect(searchChunks(chunks, 'ignored', { pages: [2, 5, 99] }).map((c) => c.page)).toEqual([2, 5]);
  });

  it('falls back to the first pages when the query has no usable terms or no match', () => {
    expect(searchChunks(chunks, 'the of and', { topK: 2 }).map((c) => c.page)).toEqual([1, 2]);
    expect(searchChunks(chunks, 'zebra', { topK: 2 }).map((c) => c.page)).toEqual([1, 2]);
    expect(searchChunks([], 'anything')).toEqual([]);
  });

  it('does not leak the internal score', () => {
    expect(searchChunks(chunks, 'translation')[0]).toEqual({ page: 1, text: chunks[0].text });
  });
});

describe('formatChunksForLLM', () => {
  it('round-trips with splitIntoPageChunks', () => {
    const chunks = splitIntoPageChunks(PDF);
    expect(splitIntoPageChunks(formatChunksForLLM(chunks))).toEqual(chunks);
  });
});

describe('token estimates', () => {
  it('estimates ~3.5 characters per token, rounding up', () => {
    expect(estimateTokens('')).toBe(0);
    expect(estimateTokens('abc')).toBe(1);
    expect(estimateTokens('a'.repeat(35))).toBe(10);
    expect(estimateTokens('a'.repeat(36))).toBe(11);
  });
  it('adds per-message overhead', () => {
    expect(estimateMessagesTokens([])).toBe(0);
    expect(estimateMessagesTokens([{ content: 'a'.repeat(35) }, { content: '' }])).toBe(18);
  });
  it('reports context usage as a capped percentage', () => {
    expect(contextUsagePercent([])).toBe(0);
    expect(contextUsagePercent([{ content: 'a'.repeat(3.5 * (MAX_CONTEXT_TOKENS / 2 - 4)) }])).toBeCloseTo(50, 5);
    expect(contextUsagePercent([{ content: 'a'.repeat(10_000_000) }])).toBe(100);
  });
});
