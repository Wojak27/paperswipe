import { describe, it, expect, vi } from 'vitest';
import { normalizePdfUrl } from '@/lib/url-normalizer';

describe('normalizePdfUrl', () => {
  it('returns an empty string for missing input', () => {
    expect(normalizePdfUrl(null)).toBe('');
    expect(normalizePdfUrl(undefined)).toBe('');
    expect(normalizePdfUrl('')).toBe('');
  });

  it('returns unparseable input trimmed and unchanged', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(normalizePdfUrl('  not a url ')).toBe('not a url');
  });

  it('leaves unknown hosts alone', () => {
    expect(normalizePdfUrl(' https://example.org/paper.pdf ')).toBe('https://example.org/paper.pdf');
  });

  describe('bioRxiv / medRxiv', () => {
    it.each([
      ['https://www.biorxiv.org/content/10.1101/2023.12.05.570123v1?rss=1', 'https://www.biorxiv.org/content/10.1101/2023.12.05.570123v1.full.pdf?rss=1'],
      ['https://www.medrxiv.org/content/10.1101/2023.12.05.570123v2', 'https://www.medrxiv.org/content/10.1101/2023.12.05.570123v2.full.pdf'],
      ['https://www.biorxiv.org/content/10.1101/2023.12.05.570123v1.full.pdf', 'https://www.biorxiv.org/content/10.1101/2023.12.05.570123v1.full.pdf'],
      // Regression: these produced ".full.full.pdf", ".full-text.full.pdf", "/.full.pdf".
      ['https://www.biorxiv.org/content/10.1101/2023.12.05.570123v1.full', 'https://www.biorxiv.org/content/10.1101/2023.12.05.570123v1.full.pdf'],
      ['https://www.biorxiv.org/content/10.1101/2023.12.05.570123v1.full-text', 'https://www.biorxiv.org/content/10.1101/2023.12.05.570123v1.full.pdf'],
      ['https://www.biorxiv.org/content/10.1101/2023.12.05.570123v1.abstract', 'https://www.biorxiv.org/content/10.1101/2023.12.05.570123v1.full.pdf'],
      ['https://www.biorxiv.org/content/10.1101/2023.12.05.570123v1/', 'https://www.biorxiv.org/content/10.1101/2023.12.05.570123v1.full.pdf'],
    ])('%s', (input, expected) => {
      expect(normalizePdfUrl(input)).toBe(expected);
    });

    it('does not rewrite non-article pages', () => {
      expect(normalizePdfUrl('https://www.biorxiv.org/')).toBe('https://www.biorxiv.org/');
      expect(normalizePdfUrl('https://www.biorxiv.org/about')).toBe('https://www.biorxiv.org/about');
    });
  });

  it('rewrites Wiley article pages to pdfdirect', () => {
    expect(normalizePdfUrl('https://onlinelibrary.wiley.com/doi/full/10.1002/hbm.70442')).toBe(
      'https://onlinelibrary.wiley.com/doi/pdfdirect/10.1002/hbm.70442',
    );
    expect(normalizePdfUrl('https://onlinelibrary.wiley.com/doi/10.1002/hbm.70442')).toBe(
      'https://onlinelibrary.wiley.com/doi/pdfdirect/10.1002/hbm.70442',
    );
    expect(normalizePdfUrl('https://onlinelibrary.wiley.com/doi/pdf/10.1002/hbm.70442')).toBe(
      'https://onlinelibrary.wiley.com/doi/pdf/10.1002/hbm.70442',
    );
  });

  it('rewrites arXiv abstract pages to the PDF', () => {
    expect(normalizePdfUrl('https://arxiv.org/abs/2312.12345v2')).toBe('https://arxiv.org/pdf/2312.12345v2');
    expect(normalizePdfUrl('https://export.arxiv.org/abs/2312.12345')).toBe('https://export.arxiv.org/pdf/2312.12345');
    expect(normalizePdfUrl('https://arxiv.org/pdf/2312.12345')).toBe('https://arxiv.org/pdf/2312.12345');
  });

  it('appends .pdf to Nature and PeerJ articles', () => {
    expect(normalizePdfUrl('https://www.nature.com/articles/s41598-025-29091-2')).toBe(
      'https://www.nature.com/articles/s41598-025-29091-2.pdf',
    );
    expect(normalizePdfUrl('https://www.nature.com/articles/s41598-025-29091-2.pdf')).toBe(
      'https://www.nature.com/articles/s41598-025-29091-2.pdf',
    );
    expect(normalizePdfUrl('https://peerj.com/articles/12345')).toBe('https://peerj.com/articles/12345.pdf');
    expect(normalizePdfUrl('https://www.nature.com/nature/volumes')).toBe('https://www.nature.com/nature/volumes');
  });

  it('points PMC articles at the direct PDF', () => {
    expect(normalizePdfUrl('https://www.ncbi.nlm.nih.gov/pmc/articles/PMC2150930/')).toBe(
      'https://pmc.ncbi.nlm.nih.gov/articles/PMC2150930/pdf/',
    );
  });

  it('rewrites PLOS article pages to the printable file, encoding the DOI', () => {
    expect(normalizePdfUrl('https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0251194')).toBe(
      'https://journals.plos.org/plosone/article/file?id=10.1371%2Fjournal.pone.0251194&type=printable',
    );
  });

  it('rewrites Frontiers, MDPI and Springer article pages', () => {
    expect(normalizePdfUrl('https://www.frontiersin.org/articles/10.3389/fnins.2024.123456/full?x=1')).toBe(
      'https://www.frontiersin.org/articles/10.3389/fnins.2024.123456/pdf',
    );
    expect(normalizePdfUrl('https://www.mdpi.com/2073-4409/12/5/789')).toBe('https://www.mdpi.com/2073-4409/12/5/789/pdf');
    expect(normalizePdfUrl('https://link.springer.com/article/10.1007/s00018-024-05123-4')).toBe(
      'https://link.springer.com/content/pdf/10.1007/s00018-024-05123-4.pdf',
    );
  });

  it('only applies publisher rules to the real publisher domains', () => {
    // Regression: hosts were matched with includes(), so look-alikes were rewritten.
    expect(normalizePdfUrl('https://arxiv.org.evil.example/abs/2312.12345')).toBe(
      'https://arxiv.org.evil.example/abs/2312.12345',
    );
    expect(normalizePdfUrl('https://notnature.com/articles/x')).toBe('https://notnature.com/articles/x');
  });
});
