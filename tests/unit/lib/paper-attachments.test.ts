import { readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';
import { extractPdfText } from '@/lib/pdf-utils';
import { questionWithPapers, rankSimilar, similaritySeed } from '@/lib/paper-attachments';
import { validSeeds } from '@/lib/llm/similar-papers';

it('reads bundled papers and extracts distinct topics from their abstracts', async () => {
  for (const [file, topic] of [['NIPS-2017-attention-is-all-you-need-Paper.pdf', 'attention'], ['HowtoReadPaper.pdf', 'reading']]) {
    const data = await readFile('public/' + file);
    const text = await extractPdfText(new File([data], file, { type: 'application/pdf' }), 12);
    const seed = similaritySeed(text);
    expect(seed.terms, seed.terms.join(', ')).toContain(topic);
    expect(validSeeds([seed])).toBe(true);
  }
});

it('ranks shared subjects, filters the original and de-duplicates matches', () => {
  const seeds = [similaritySeed('Attention in transformers. Abstract Attention improves training.'),
    similaritySeed('Translation systems. Abstract Translation of sentences across languages.')];
  const works = ['Attention in transformers', 'Attention for language', 'Attention and translation', 'Another topic', 'Attention and translation']
    .map((title, i) => ({ title, url: 'https://openalex.org/W' + i, abstract: '' }));
  const ranked = rankSimilar(seeds, works);
  expect(ranked.map(r => r.work.title)).toEqual(['Attention and translation', 'Attention for language']);
  expect(ranked[0].matches.map(m => m.paper)).toEqual([1, 2]);
  expect(validSeeds(Array(6).fill(seeds[0]))).toBe(false);
  expect(validSeeds([{ terms: ['bad input'], opening: '' }])).toBe(false);
});

it('includes evidence from every PDF without sending filenames or entire documents', () => {
  const content = questionWithPapers('Compare them', Array.from({length: 5}, (_, i) =>
    ({ name: 'private.pdf', text: 'Study ' + i + ' Abstract ' + 'results '.repeat(5000) })));
  expect(content.length).toBeLessThan(5600);
  expect(content).not.toContain('private.pdf');
  expect(content).toContain('Study 4');
});
