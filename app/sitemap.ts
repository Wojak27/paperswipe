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
      url: `${baseUrl}/deck`,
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
      url: `${baseUrl}/leaderboard`,
      lastModified: currentDate,
      changeFrequency: 'daily',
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
  let paperPages: MetadataRoute.Sitemap = [];
  let readingListPages: MetadataRoute.Sitemap = [];
  let sourcePages: MetadataRoute.Sitemap = [];
  let authorPages: MetadataRoute.Sitemap = [];
  let topicPages: MetadataRoute.Sitemap = [];

  try {
    const supabase = await createClient();

    // Get most recently added works (up to 5000 for sitemap)
    const { data: works } = await supabase
      .from('works')
      .select('id, publication_date')
      .order('created_at', { ascending: false })
      .limit(5000);

    if (works && works.length > 0) {
      paperPages = works.map(work => ({
        url: `${baseUrl}/paper/${work.id}`,
        lastModified: work.publication_date ? new Date(work.publication_date) : currentDate,
        changeFrequency: 'monthly' as const,
        priority: 0.6,
      }));
      console.log(`[Sitemap] Added ${paperPages.length} paper pages`);
    }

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

    // Get sources (journals, conferences, venues)
    const { data: sources } = await supabase
      .from('sources')
      .select('id')
      .limit(1000);

    if (sources && sources.length > 0) {
      sourcePages = sources.map(source => ({
        url: `${baseUrl}/source/${source.id}`,
        lastModified: currentDate,
        changeFrequency: 'monthly' as const,
        priority: 0.5,
      }));
      console.log(`[Sitemap] Added ${sourcePages.length} source pages`);
    }

    // Get top authors by citation count
    const { data: authors } = await supabase
      .from('authors')
      .select('id')
      .order('cited_by_count', { ascending: false })
      .limit(2000);

    if (authors && authors.length > 0) {
      authorPages = authors.map(author => ({
        url: `${baseUrl}/author/${author.id}`,
        lastModified: currentDate,
        changeFrequency: 'monthly' as const,
        priority: 0.5,
      }));
      console.log(`[Sitemap] Added ${authorPages.length} author pages`);
    }

    // Get topics
    const { data: topics } = await supabase
      .from('topics')
      .select('id')
      .limit(500);

    if (topics && topics.length > 0) {
      topicPages = topics.map(topic => ({
        url: `${baseUrl}/topic/${topic.id}`,
        lastModified: currentDate,
        changeFrequency: 'monthly' as const,
        priority: 0.5,
      }));
      console.log(`[Sitemap] Added ${topicPages.length} topic pages`);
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

  return [...staticPages, ...wikiStaticPages, ...paperPages, ...readingListPages, ...sourcePages, ...authorPages, ...topicPages];
}
