import { MAX_PAPERS, rankSimilar, type SimilaritySeed } from '@/lib/paper-attachments';
import { searchLiterature } from './literature-search';

export function validSeeds(value: unknown): value is SimilaritySeed[] {
  return Array.isArray(value) && value.length > 0 && value.length <= MAX_PAPERS &&
    value.every(seed => typeof seed?.opening === 'string' && seed.opening.length <= 2000 &&
      Array.isArray(seed.terms) && seed.terms.length > 0 && seed.terms.length <= 8 &&
      seed.terms.every((term: unknown) => typeof term === 'string' && /^\p{L}{4,35}$/u.test(term)));
}

export async function similarPapers(seeds: SimilaritySeed[], db: Parameters<typeof searchLiterature>[1]) {
  const queries = new Map(seeds.map(({ terms }) => [terms.join(' '), terms]));
  const responses = await Promise.allSettled([...queries.values()].map(terms =>
    searchLiterature(terms.slice(0, 3).join(' '), db, terms)
  ));
  const successes = responses.flatMap(r => r.status === 'fulfilled' ? [r.value] : []);
  if (!successes.length) return 'Paper search is unavailable. Try again or ask a question about the PDFs.';
  const matches = rankSimilar(seeds, successes.flatMap(r => r.works));
  const lines = matches.map(({ work, matches }) => {
    const terms = [...new Set(matches.flatMap(m => m.overlap))].slice(0, 4);
    const papers = matches.map(m => m.paper).join(', ');
    const title = work.title.replace(/[\[\]<>\r\n]/g, ' ');
    return `- [${title}](${work.url})${work.year ? ' (' + work.year + ')' : ''}  \n  PDF ${papers} · ${terms.join(', ')}`;
  });
  return [
    matches.length ? '**Similar papers** · Ranked by shared terms in titles and abstracts' : 'No other papers matched these terms. Try asking about a specific topic.',
    ...lines,
    successes.some(r => r.source === 'PaperSwipe') && '*OpenAlex was unavailable for some searches. Those results use PaperSwipe’s index.*',
    successes.length < queries.size && '*Some searches failed. These results are partial.*',
  ].filter(Boolean).join('\n\n');
}
