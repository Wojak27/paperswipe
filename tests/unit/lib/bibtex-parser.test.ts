import { describe, it, expect } from 'vitest';
import { parseBibTeX } from '@/lib/bibtex-parser';

describe('parseBibTeX', () => {
  it('parses a standard entry', () => {
    const [entry] = parseBibTeX(`
      @article{vaswani2017,
        title = {Attention Is All You Need},
        author = {Vaswani, Ashish and Shazeer, Noam},
        year = {2017},
        doi = {10.5555/3295222.3295349}
      }`);
    expect(entry).toEqual({
      key: 'vaswani2017',
      type: 'article',
      doi: '10.5555/3295222.3295349',
      title: 'Attention Is All You Need',
      author: 'Vaswani, Ashish and Shazeer, Noam',
      year: '2017',
    });
  });

  it('parses several entries and lower-cases types and field names', () => {
    const entries = parseBibTeX(`
      @InProceedings{a, TITLE = {One}, Year = 2020}
      @book{b, title = "Two", year = "2021"}`);
    expect(entries.map((e) => [e.type, e.key, e.title, e.year])).toEqual([
      ['inproceedings', 'a', 'One', '2020'],
      ['book', 'b', 'Two', '2021'],
    ]);
  });

  it('skips @string, @preamble and @comment blocks', () => {
    const entries = parseBibTeX(`
      @string{nips = {NeurIPS}}
      @preamble{"\\newcommand{\\x}{y}"}
      @comment{ignore me, title = {nope}}
      @misc{real, title = {Kept}}`);
    expect(entries.map((e) => e.key)).toEqual(['real']);
  });

  it('handles nested braces and quoted values containing braces', () => {
    const [a, b] = parseBibTeX(`
      @article{a, title = {{BERT}: Pre-training of {Deep} Bidirectional Transformers}}
      @article{b, title = "The {GPU} Era, Revisited", year = 2019}`);
    expect(a.title).toBe('BERT: Pre-training of Deep Bidirectional Transformers');
    expect(b.title).toBe('The GPU Era, Revisited');
    expect(b.year).toBe('2019');
  });

  it('falls back to the biblatex date field for the year', () => {
    expect(parseBibTeX('@online{x, title = {T}, date = {2023-05-01}}')[0].year).toBe('2023');
  });

  it('collapses whitespace in multi-line titles', () => {
    const [e] = parseBibTeX('@article{x, title = {A very\n      long   title}}');
    expect(e.title).toBe('A very long title');
  });

  it('turns LaTeX accents into the real characters', () => {
    const [e] = parseBibTeX(`@article{x,
      title = {Schr{\\"o}dinger and Poincar\\'e meet Erd\\H{o}s and Fran\\c{c}ois},
      author = {M{\\"u}ller, J{\\"u}rgen}}`);
    expect(e.title).toBe('Schrödinger and Poincaré meet Erdős and François');
    expect(e.author).toBe('Müller, Jürgen');
  });

  it('unwraps formatting commands instead of corrupting them', () => {
    // Regression: "\\textbf{Deep}" became "extbfDeep" because "\\t" was read as
    // an accent command.
    const [e] = parseBibTeX('@article{x, title = {\\textbf{Deep} \\textit{Residual} \\emph{Learning}}}');
    expect(e.title).toBe('Deep Residual Learning');
  });

  it('keeps the name of other commands and drops math delimiters', () => {
    const [e] = parseBibTeX('@article{x, title = {$\\beta$-VAE: learning with \\LaTeX\\ and \\underline{care}}}');
    expect(e.title).toBe('beta-VAE: learning with LaTeX and care');
  });

  it('normalises DOIs given as URLs or with a doi: prefix', () => {
    const entries = parseBibTeX(`
      @article{a, doi = {https://doi.org/10.1000/ABC}}
      @article{b, doi = {http://dx.doi.org/10.1000/def}}
      @article{c, doi = {doi:10.1000/ghi}}`);
    expect(entries.map((e) => e.doi)).toEqual(['10.1000/ABC', '10.1000/def', '10.1000/ghi']);
  });

  it('ignores entries without a key/field separator and survives garbage', () => {
    expect(parseBibTeX('@article{nokey}')).toEqual([]);
    expect(parseBibTeX('')).toEqual([]);
    expect(parseBibTeX('just some text with an @ sign and {braces}')).toEqual([]);
  });

  it('does not hang or throw on an unterminated entry', () => {
    const entries = parseBibTeX('@article{x, title = {Unclosed');
    expect(entries).toHaveLength(1);
    expect(entries[0].key).toBe('x');
  });
});
