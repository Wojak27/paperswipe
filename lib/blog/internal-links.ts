import { blogGroups } from '@/lib/blog-posts';

const RESERVED_SLUGS = new Set(blogGroups.map((g) => g.id));
const MAX_LINKS = 5;

/**
 * Strip any /blog/ links from the content that don't match known slugs.
 * LLMs sometimes hallucinate internal URLs.
 */
export function stripBrokenBlogLinks(
  content: string,
  validSlugs: Set<string>,
): string {
  // Match markdown links pointing to /blog/...
  return content.replace(
    /\[([^\]]+)\]\(\/blog\/([a-z0-9-]+)\)/g,
    (fullMatch, linkText, slug) => {
      if (validSlugs.has(slug)) return fullMatch; // keep valid links
      return linkText; // remove link, keep the text
    },
  );
}

/** Inject internal links into article content by matching existing post titles. */
export function injectInternalLinks(
  content: string,
  existingPosts: { slug: string; title: string }[],
): { content: string; injectedLinks: { anchor: string; href: string }[] } {
  const injectedLinks: { anchor: string; href: string }[] = [];
  let updatedContent = content;

  // Sort by title length descending to match longer phrases first
  const sorted = [...existingPosts]
    .filter((p) => !RESERVED_SLUGS.has(p.slug))
    .sort((a, b) => b.title.length - a.title.length);

  for (const post of sorted) {
    if (injectedLinks.length >= MAX_LINKS) break;

    // Escape special regex characters in title
    const escaped = post.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    // Match the first occurrence that isn't already inside a markdown link
    // Negative lookbehind for [ and negative lookahead for ]( to avoid double-linking
    const regex = new RegExp(
      `(?<!\\[)\\b(${escaped})\\b(?!\\]\\()`,
      'i',
    );

    const match = updatedContent.match(regex);
    if (match && match.index !== undefined) {
      const original = match[0];
      const href = `/blog/${post.slug}`;
      const link = `[${original}](${href})`;
      updatedContent =
        updatedContent.slice(0, match.index) +
        link +
        updatedContent.slice(match.index + original.length);

      injectedLinks.push({ anchor: original, href });
    }
  }

  return { content: updatedContent, injectedLinks };
}
