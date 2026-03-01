import {
  blogPosts as hardcodedPosts,
  blogGroups,
  type BlogPost,
  type BlogGroup,
  getBlogPost,
  getGroupById,
  getPostsByGroup,
} from '@/lib/blog-posts';
import { createClient } from '@supabase/supabase-js';

export interface UnifiedBlogPost extends BlogPost {
  id?: string;
  source: 'hardcoded' | 'database';
  targetKeyword?: string;
  metaTitle?: string;
  metaDescription?: string;
  citations?: any[];
}

function getAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  );
}

/** Convert a DB blog post row to the unified format. */
function dbPostToUnified(row: any): UnifiedBlogPost {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    subtitle: row.subtitle || '',
    author: row.author,
    readTime: row.read_time || '',
    publishedAt: row.published_at || row.created_at,
    tags: row.tags || [],
    excerpt: row.excerpt || '',
    sourceUrl: row.source_url || '',
    content: row.content,
    group: row.group_id || 'automated',
    image: row.image_url || undefined,
    source: 'database',
    targetKeyword: row.target_keyword,
    metaTitle: row.meta_title,
    metaDescription: row.meta_description,
    citations: row.citations || [],
  };
}

/** Get all published blog posts (hardcoded + DB), sorted by date descending. */
export async function getAllBlogPosts(): Promise<UnifiedBlogPost[]> {
  const hardcoded: UnifiedBlogPost[] = hardcodedPosts.map((p) => ({
    ...p,
    source: 'hardcoded' as const,
  }));

  try {
    const supabase = getAdminClient();
    const { data, error } = await supabase
      .from('blog_posts')
      .select('*')
      .eq('status', 'published')
      .order('published_at', { ascending: false });

    if (error) {
      console.error('[UnifiedPosts] DB error:', error);
      return hardcoded;
    }

    const dbPosts = (data || []).map(dbPostToUnified);

    // Merge, deduplicate by slug (DB wins on conflict)
    const dbSlugs = new Set(dbPosts.map((p) => p.slug));
    const filtered = hardcoded.filter((p) => !dbSlugs.has(p.slug));

    return [...dbPosts, ...filtered].sort(
      (a, b) =>
        new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
    );
  } catch {
    return hardcoded;
  }
}

/** Get a single blog post by slug. Checks hardcoded first, then DB. */
export async function getBlogPostBySlug(
  slug: string,
): Promise<UnifiedBlogPost | undefined> {
  // Check hardcoded posts first
  const hardcoded = getBlogPost(slug);
  if (hardcoded) {
    return { ...hardcoded, source: 'hardcoded' };
  }

  // Check DB
  try {
    const supabase = getAdminClient();
    const { data, error } = await supabase
      .from('blog_posts')
      .select('*')
      .eq('slug', slug)
      .eq('status', 'published')
      .single();

    if (error || !data) return undefined;
    return dbPostToUnified(data);
  } catch {
    return undefined;
  }
}

/** Get only published DB posts (for sitemap, listing). */
export async function getPublishedDBPosts(): Promise<UnifiedBlogPost[]> {
  try {
    const supabase = getAdminClient();
    const { data, error } = await supabase
      .from('blog_posts')
      .select('*')
      .eq('status', 'published')
      .order('published_at', { ascending: false });

    if (error) return [];
    return (data || []).map(dbPostToUnified);
  } catch {
    return [];
  }
}

// Re-export hardcoded helpers for convenience
export { blogGroups, getGroupById, getPostsByGroup, hardcodedPosts };
