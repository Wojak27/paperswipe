import { blogGroups, getAllSlugs } from '@/lib/blog-posts';

const RESERVED_SLUGS = new Set([
  ...blogGroups.map((g) => g.id),
  'blog',
  'admin',
  'api',
]);

/** Generate a URL-safe slug from a title, ensuring no collisions with existing slugs. */
export function generateSlug(title: string, existingSlugs?: string[]): string {
  const slug =
    title
      // "é" -> "e" + combining accent, then drop the accents, so accented
      // letters are transliterated rather than deleted.
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .slice(0, 80)
      // Trim after truncating: the cut can land right after a hyphen.
      .replace(/^-+|-+$/g, '') ||
    // Titles with no Latin letters or digits would otherwise give "".
    'post';

  const allExisting = new Set([
    ...getAllSlugs(),
    ...(existingSlugs || []),
  ]);

  // Avoid reserved and existing slugs
  let candidate = slug;
  let counter = 1;
  while (RESERVED_SLUGS.has(candidate) || allExisting.has(candidate)) {
    candidate = `${slug}-${counter}`;
    counter++;
  }

  return candidate;
}

/** Estimate read time from word count. */
export function estimateReadTime(content: string): string {
  const wordCount = content.split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.ceil(wordCount / 250));
  return `${minutes} min read`;
}

/** Generate a meta description from content, capped at 160 chars. */
export function generateMetaDescription(
  excerpt: string | undefined,
  content: string,
): string {
  if (excerpt && excerpt.length >= 50) {
    return excerpt.length > 160 ? excerpt.slice(0, 157) + '...' : excerpt;
  }

  // Strip markdown formatting for clean plain text
  const plain = content
    .replace(/#{1,6}\s+/g, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\n+/g, ' ')
    .trim();

  return plain.length > 160 ? plain.slice(0, 157) + '...' : plain;
}

/** Normalize a keyword for deduplication. */
export function normalizeKeyword(keyword: string): string {
  return keyword
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
