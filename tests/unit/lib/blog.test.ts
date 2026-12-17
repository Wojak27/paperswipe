import { describe, it, expect } from 'vitest';
import { generateSlug, estimateReadTime, generateMetaDescription, normalizeKeyword } from '@/lib/blog/seo-utils';
import { formatWebCitations } from '@/lib/blog/citations';
import { stripBrokenBlogLinks, injectInternalLinks } from '@/lib/blog/internal-links';
import { blogGroups, getAllSlugs } from '@/lib/blog-posts';

describe('generateSlug', () => {
  it('makes a lowercase, hyphenated, URL-safe slug', () => {
    expect(generateSlug('How to Read a Paper: 10 Tips & Tricks!')).toBe('how-to-read-a-paper-10-tips-tricks');
    expect(generateSlug('  spaced   out -- title  ')).toBe('spaced-out-title');
  });

  it('transliterates accented letters instead of dropping them', () => {
    expect(generateSlug('Café Schrödinger déjà vu')).toBe('cafe-schrodinger-deja-vu');
  });

  it('caps the length without leaving a trailing hyphen', () => {
    const slug = generateSlug(`${'a'.repeat(79)} tail of the title`);
    expect(slug).toBe('a'.repeat(79));
    expect(slug.length).toBeLessThanOrEqual(80);
  });

  it('never returns an empty slug', () => {
    // Regression: a title with no Latin letters or digits produced "".
    expect(generateSlug('!!!')).toBe('post');
    expect(generateSlug('深度学习')).toBe('post');
    expect(generateSlug('')).toBe('post');
  });

  it('avoids reserved route names and existing slugs', () => {
    expect(generateSlug('Blog')).toBe('blog-1');
    expect(generateSlug('Admin')).toBe('admin-1');
    expect(generateSlug(blogGroups[0].id)).toBe(`${blogGroups[0].id}-1`);
    expect(generateSlug('My Post', ['my-post', 'my-post-1'])).toBe('my-post-2');
    const existing = getAllSlugs()[0];
    expect(generateSlug(existing.replace(/-/g, ' '))).toBe(`${existing}-1`);
  });
});

describe('estimateReadTime', () => {
  it('assumes 250 words a minute with a one-minute floor', () => {
    expect(estimateReadTime('')).toBe('1 min read');
    expect(estimateReadTime('word '.repeat(250))).toBe('1 min read');
    expect(estimateReadTime('word '.repeat(251))).toBe('2 min read');
    expect(estimateReadTime('word\n'.repeat(1000))).toBe('4 min read');
  });
});

describe('generateMetaDescription', () => {
  const longExcerpt = 'An excerpt that is comfortably longer than fifty characters in total.';

  it('prefers a usable excerpt', () => {
    expect(generateMetaDescription(longExcerpt, 'content')).toBe(longExcerpt);
  });
  it('truncates to 160 characters with an ellipsis', () => {
    const out = generateMetaDescription('x'.repeat(300), '');
    expect(out).toHaveLength(160);
    expect(out.endsWith('...')).toBe(true);
  });
  it('falls back to the content with markdown stripped', () => {
    expect(generateMetaDescription('too short', '## Title\n\nSome **bold** and *italic* text with a [link](https://x.y) and `code`.')).toBe(
      'Title Some bold and italic text with a link and code.',
    );
    expect(generateMetaDescription(undefined, 'word '.repeat(100))).toHaveLength(160);
  });
});

describe('normalizeKeyword', () => {
  it('lowercases, strips punctuation and collapses spaces', () => {
    expect(normalizeKeyword('  Large-Language   Models (LLMs)! ')).toBe('largelanguage models llms');
  });
});

describe('formatWebCitations', () => {
  const sources = [
    { title: 'First', url: 'https://a.example' },
    { title: 'Second', url: 'https://b.example' },
    { title: 'Third', url: 'https://c.example' },
  ] as any[];

  it('links in-text markers and appends a references section', () => {
    const { citations, contentWithCitations } = formatWebCitations('Claim [1]. Both [2, 3]. Unknown [9]. [CITE:foo]', sources);
    expect(citations).toEqual([
      { marker: '[1]', title: 'First', url: 'https://a.example' },
      { marker: '[2]', title: 'Second', url: 'https://b.example' },
      { marker: '[3]', title: 'Third', url: 'https://c.example' },
    ]);
    expect(contentWithCitations).toContain('Claim [[1]](#ref-1).');
    expect(contentWithCitations).toContain('Both [[2]](#ref-2) [[3]](#ref-3).');
    expect(contentWithCitations).toContain('Unknown [9].');
    expect(contentWithCitations).not.toContain('CITE:');
    expect(contentWithCitations).toContain('## References\n\n<a id="ref-1"></a>[1] [First](https://a.example)');
  });

  it('leaves existing markdown links and partially-unknown groups alone', () => {
    const { contentWithCitations } = formatWebCitations('See [1](https://x.example) and [1, 9].', sources);
    expect(contentWithCitations).toContain('See [1](https://x.example) and [1, 9].');
  });

  it('does not add a second references section', () => {
    const content = 'Body [1]\n\n## References\n\n[1] Existing';
    expect(formatWebCitations(content, sources).contentWithCitations).toBe(content);
  });

  it('does nothing visible when there are no sources', () => {
    expect(formatWebCitations('Body [1] [CITE:x]', []).contentWithCitations).toBe('Body [1] ');
  });
});

describe('stripBrokenBlogLinks', () => {
  it('keeps links to known posts and unlinks hallucinated ones', () => {
    const out = stripBrokenBlogLinks('[real](/blog/real-post) and [fake](/blog/made-up) and [ext](https://x.y)', new Set(['real-post']));
    expect(out).toBe('[real](/blog/real-post) and fake and [ext](https://x.y)');
  });
});

describe('injectInternalLinks', () => {
  it('links the first mention of each post title, longest titles first', () => {
    const { content, injectedLinks } = injectInternalLinks('Read about deep learning and Deep Learning Basics today. Deep learning again.', [
      { slug: 'dl', title: 'Deep Learning' },
      { slug: 'dl-basics', title: 'Deep Learning Basics' },
    ]);
    expect(content).toBe(
      'Read about [deep learning](/blog/dl) and [Deep Learning Basics](/blog/dl-basics) today. Deep learning again.',
    );
    expect(injectedLinks).toEqual([
      { anchor: 'Deep Learning Basics', href: '/blog/dl-basics' },
      { anchor: 'deep learning', href: '/blog/dl' },
    ]);
  });

  it('does not link text that is already a link, and treats titles literally', () => {
    const { content } = injectInternalLinks('See [C++ (advanced)](/blog/cpp) and C++ (advanced) tips.', [
      { slug: 'cpp', title: 'C++ (advanced)' },
    ]);
    expect(content.match(/\]\(\/blog\/cpp\)/g)).toHaveLength(1);
  });

  it('adds at most five links and skips group pages', () => {
    const posts = Array.from({ length: 8 }, (_, i) => ({ slug: `p${i}`, title: `Topic${i}` }));
    const text = posts.map((p) => p.title).join(' ');
    expect(injectInternalLinks(text, posts).injectedLinks).toHaveLength(5);
    expect(injectInternalLinks('Group', [{ slug: blogGroups[0].id, title: 'Group' }]).injectedLinks).toEqual([]);
  });
});
