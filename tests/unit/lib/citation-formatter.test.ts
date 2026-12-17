import { describe, it, expect, vi } from 'vitest';
import {
  sanitizeBibTeXString,
  sanitizeRISString,
  generateCitationKey,
  formatAuthorsForBibTeX,
  formatAuthorsForRIS,
  getPublicationType,
  extractYear,
  generateBibTeX,
  generateBibTeXFile,
  generateRIS,
  generateRISFile,
  exportCitations,
  type CitablePaper,
} from '@/lib/citation-formatter';

const paper = (over: Partial<CitablePaper> = {}): CitablePaper => ({
  id: 'W2741809807',
  title: 'Attention Is All You Need',
  authors: ['Ashish Vaswani', 'Noam Shazeer'],
  published_at: '2017-06-12',
  abs_url: 'https://openalex.org/W2741809807',
  ...over,
});

describe('sanitizeBibTeXString', () => {
  it('escapes LaTeX special characters', () => {
    expect(sanitizeBibTeXString('R&D: 100% of #1')).toBe('R\\&D: 100\\% of \\#1');
    expect(sanitizeBibTeXString('a_b')).toBe('a\\_b');
  });

  it('escapes a dollar sign without mangling the escape itself', () => {
    // Regression: "$" became "\textbackslash{}$" because backslashes were
    // escaped after the dollar had already been escaped.
    expect(sanitizeBibTeXString('Costs $5')).toBe('Costs \\$5');
  });

  it('escapes a literal backslash exactly once', () => {
    expect(sanitizeBibTeXString('a\\b')).toBe('a\\textbackslash{}b');
  });

  it('drops braces so a value cannot unbalance the entry', () => {
    expect(sanitizeBibTeXString('{BERT}: pre-training}')).toBe('BERT: pre-training');
  });

  it('returns an empty string for empty input', () => {
    expect(sanitizeBibTeXString('')).toBe('');
    expect(sanitizeBibTeXString(undefined as unknown as string)).toBe('');
  });
});

describe('sanitizeRISString', () => {
  it('flattens line breaks, which would otherwise start a bogus RIS tag', () => {
    expect(sanitizeRISString('line one\r\nline two\n')).toBe('line one line two');
  });
});

describe('generateCitationKey', () => {
  it('prefixes the year and normalises unsafe characters', () => {
    expect(generateCitationKey('arXiv:1706.03762', 2017)).toBe('2017_arxiv_1706_03762');
  });
  it('omits the year when unknown', () => {
    expect(generateCitationKey('W123')).toBe('w123');
  });
});

describe('author formatting', () => {
  it('puts the surname first for BibTeX', () => {
    expect(formatAuthorsForBibTeX(['Ashish Vaswani', 'Geoffrey E. Hinton'])).toBe(
      'Vaswani, Ashish and Hinton, Geoffrey E.',
    );
  });
  it('keeps names that are already "Last, First"', () => {
    expect(formatAuthorsForBibTeX(['Hinton, Geoffrey'])).toBe('Hinton, Geoffrey');
    expect(formatAuthorsForRIS(['Hinton, Geoffrey'])).toEqual(['Hinton, Geoffrey']);
  });
  it('handles single-word names and skips blanks', () => {
    expect(formatAuthorsForBibTeX(['Plato', '  ', ''])).toBe('Plato');
    expect(formatAuthorsForRIS(['Plato', ''])).toEqual(['Plato']);
  });
  it('returns nothing for a missing list', () => {
    expect(formatAuthorsForBibTeX([])).toBe('');
    expect(formatAuthorsForRIS(undefined as unknown as string[])).toEqual([]);
  });
});

describe('extractYear', () => {
  it('reads the year from an ISO date', () => {
    expect(extractYear('2017-06-12')).toBe(2017);
    expect(extractYear('2017-06-12T10:00:00Z')).toBe(2017);
  });
  it('does not shift January 1st into the previous year west of UTC', () => {
    vi.stubEnv('TZ', 'America/Los_Angeles');
    expect(extractYear('2024-01-01')).toBe(2024);
  });
  it('returns null instead of NaN for unparseable dates', () => {
    expect(extractYear('not a date')).toBeNull();
    expect(extractYear('')).toBeNull();
    expect(extractYear(null as unknown as string)).toBeNull();
  });
});

describe('generateBibTeX', () => {
  it('renders an article entry', () => {
    expect(generateBibTeX(paper())).toBe(
      [
        '@article{2017_w2741809807,',
        '  title = {Attention Is All You Need},',
        '  author = {Vaswani, Ashish and Shazeer, Noam},',
        '  year = {2017},',
        '  url = {https://openalex.org/W2741809807},',
        '}',
      ].join('\n'),
    );
  });

  it('uses inproceedings with a booktitle when there is a venue', () => {
    const out = generateBibTeX(paper({ venue: 'NeurIPS' }));
    expect(getPublicationType(paper({ venue: 'NeurIPS' }))).toBe('inproceedings');
    expect(out).toContain('@inproceedings{');
    expect(out).toContain('  booktitle = {NeurIPS},');
  });

  it('adds arXiv eprint fields for arXiv ids', () => {
    const out = generateBibTeX(paper({ id: '1706.03762', categories: ['cs.CL'] }));
    expect(out).toContain('  eprint = {1706.03762},');
    expect(out).toContain('  archivePrefix = {arXiv},');
    expect(out).toContain('  primaryClass = {cs.CL},');
  });

  it('prefers an explicit year and includes the DOI', () => {
    const out = generateBibTeX(paper({ year: 2018, doi: '10.1000/xyz' }));
    expect(out).toContain('  year = {2018},');
    expect(out).toContain('  doi = {10.1000/xyz},');
  });

  it('leaves the year out rather than writing NaN when the date is unusable', () => {
    const out = generateBibTeX(paper({ published_at: 'unknown' }));
    expect(out).not.toMatch(/nan/i);
    expect(out).not.toContain('year =');
    expect(out).toContain('@article{w2741809807,');
  });

  it('only adds an ellipsis when the abstract was actually truncated', () => {
    expect(generateBibTeX(paper({ abstract: 'Short abstract.' }))).toContain('  abstract = {Short abstract.},');
    const long = generateBibTeX(paper({ abstract: 'x'.repeat(600) }));
    expect(long).toContain(`  abstract = {${'x'.repeat(500)}...},`);
  });

  it('keeps every entry brace-balanced even with hostile titles', () => {
    const out = generateBibTeX(paper({ title: 'Evil } title {{ with $ and \\ and %' }));
    const opens = (out.match(/(?<!\\)\{/g) || []).length;
    const closes = (out.match(/(?<!\\)\}/g) || []).length;
    expect(opens).toBe(closes);
  });
});

describe('generateBibTeXFile', () => {
  it('joins entries and adds a comment header for a named project', () => {
    const out = generateBibTeXFile([paper(), paper({ id: 'W2' })], 'My 100% list');
    expect(out.startsWith('% BibTeX bibliography for "My 100\\% list"\n% Generated by PaperSwipe\n')).toBe(true);
    expect(out.match(/@article\{/g)).toHaveLength(2);
  });
  it('gives colliding citation keys a suffix so reference managers keep both', () => {
    const out = generateBibTeXFile([paper(), paper()]);
    expect(out).toContain('@article{2017_w2741809807,');
    expect(out).toContain('@article{2017_w2741809807_2,');
  });
});

describe('generateRIS', () => {
  it('renders a well-formed record', () => {
    expect(generateRIS(paper({ doi: '10.1000/xyz', categories: ['cs.CL', 'cs.LG'] }))).toBe(
      [
        'TY  - JOUR',
        'TI  - Attention Is All You Need',
        'AU  - Vaswani, Ashish',
        'AU  - Shazeer, Noam',
        'PY  - 2017',
        'UR  - https://openalex.org/W2741809807',
        'DO  - 10.1000/xyz',
        'KW  - cs.CL',
        'KW  - cs.LG',
        'ER  - ',
        '',
      ].join('\n'),
    );
  });

  it('uses CONF and T2 for papers with a venue', () => {
    const out = generateRIS(paper({ venue: 'NeurIPS' }));
    expect(out.startsWith('TY  - CONF\n')).toBe(true);
    expect(out).toContain('T2  - NeurIPS\n');
  });

  it('ends each record exactly once, with the citation note inside it', () => {
    // Regression: a citation count emitted "ER" twice with the note between them,
    // which left the note outside any record.
    const out = generateRIS(paper({ citation_count: 42 }));
    expect(out.match(/^ER {2}- $/gm)).toHaveLength(1);
    expect(out.indexOf('N1  - 42 citations')).toBeGreaterThan(-1);
    expect(out.indexOf('N1  - 42 citations')).toBeLessThan(out.indexOf('ER  - '));
    expect(out.trimEnd().endsWith('ER  -')).toBe(true);
  });

  it('omits the year when it is unknown', () => {
    expect(generateRIS(paper({ published_at: 'n/a' }))).not.toContain('PY  -');
  });
});

describe('generateRISFile', () => {
  it('contains only records: every one starts with TY and ends with ER', () => {
    // Regression: a "TI/DA" preamble before the first TY made importers reject
    // or misparse the file.
    const out = generateRISFile([paper(), paper({ id: 'W2' })], 'Reading list');
    expect(out.startsWith('TY  - ')).toBe(true);
    expect(out.match(/^TY {2}- /gm)).toHaveLength(2);
    expect(out.match(/^ER {2}- $/gm)).toHaveLength(2);
  });
});

describe('exportCitations', () => {
  it('names the file after the project and date', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-03-04T12:00:00Z'));
    const bib = exportCitations([paper()], 'bibtex', 'My Project!');
    expect(bib.filename).toBe('my_project__2026-03-04.bib');
    expect(bib.mimeType).toBe('application/x-bibtex');
    const ris = exportCitations([paper()], 'ris');
    expect(ris.filename).toBe('papers_2026-03-04.ris');
    expect(ris.mimeType).toBe('application/x-research-info-systems');
    expect(ris.content.startsWith('TY  - ')).toBe(true);
  });
});
