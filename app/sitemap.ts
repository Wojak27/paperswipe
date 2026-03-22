import { MetadataRoute } from 'next';
import { createClient } from '@/lib/supabase/server';
import { blogPosts, blogGroups } from '@/lib/blog-posts';
import { wikiPages } from '@/app/wiki/wiki-config';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = 'https://paperswipe.co';
  const currentDate = new Date();

  // Wiki pages
  const wikiStaticPages: MetadataRoute.Sitemap = wikiPages.map((page) => ({
    url: `${baseUrl}/wiki/${page.slug}`,
    lastModified: currentDate,
    changeFrequency: 'monthly' as const,
    priority: 0.6,
  }));

  // Static pages
  const staticPages: MetadataRoute.Sitemap = [
    {
      url: baseUrl,
      lastModified: currentDate,
      changeFrequency: 'daily',
      priority: 1,
    },
    {
      url: `${baseUrl}/about`,
      lastModified: currentDate,
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/try`,
      lastModified: currentDate,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/console/deck`,
      lastModified: currentDate,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/pricing`,
      lastModified: currentDate,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/pro`,
      lastModified: currentDate,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/faq`,
      lastModified: currentDate,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/privacy`,
      lastModified: currentDate,
      changeFrequency: 'monthly',
      priority: 0.4,
    },
    {
      url: `${baseUrl}/terms`,
      lastModified: currentDate,
      changeFrequency: 'monthly',
      priority: 0.4,
    },
    {
      url: `${baseUrl}/blog`,
      lastModified: currentDate,
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    ...blogGroups.map((group) => ({
      url: `${baseUrl}/blog/${group.id}`,
      lastModified: currentDate,
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    })),
    ...blogPosts.map((post) => ({
      url: `${baseUrl}/blog/${post.slug}`,
      lastModified: new Date(post.publishedAt),
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    })),
  ];

  // Fetch dynamic pages from database for sitemap
  let readingListPages: MetadataRoute.Sitemap = [];

  try {
    const supabase = await createClient();

    // Get public reading lists
    const { data: readingLists } = await supabase
      .from('reading_lists')
      .select('slug, updated_at')
      .eq('is_public', true)
      .order('updated_at', { ascending: false })
      .limit(500);

    if (readingLists && readingLists.length > 0) {
      readingListPages = readingLists.map(list => ({
        url: `${baseUrl}/reading-list/${list.slug}`,
        lastModified: list.updated_at ? new Date(list.updated_at) : currentDate,
        changeFrequency: 'weekly' as const,
        priority: 0.7,
      }));
      console.log(`[Sitemap] Added ${readingListPages.length} reading list pages`);
    }

    // Get published DB blog posts
    const { data: dbBlogPosts } = await supabase
      .from('blog_posts')
      .select('slug, published_at, updated_at')
      .eq('status', 'published')
      .order('published_at', { ascending: false });

    if (dbBlogPosts && dbBlogPosts.length > 0) {
      const dbBlogPages: MetadataRoute.Sitemap = dbBlogPosts.map((post) => ({
        url: `${baseUrl}/blog/${post.slug}`,
        lastModified: post.updated_at ? new Date(post.updated_at) : new Date(post.published_at),
        changeFrequency: 'monthly' as const,
        priority: 0.6,
      }));
      staticPages.push(...dbBlogPages);
      console.log(`[Sitemap] Added ${dbBlogPages.length} DB blog pages`);
    }
  } catch (error) {
    console.error('[Sitemap] Error fetching data for sitemap:', error);
    // Continue with static pages even if fetch fails
  }

  return [...staticPages, ...wikiStaticPages, ...readingListPages];
}
