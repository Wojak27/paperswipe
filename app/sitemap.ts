import { MetadataRoute } from 'next';
import { createClient } from '@/lib/supabase/server';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = 'https://paperswipe.com';
  const currentDate = new Date();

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
  ];

  // Fetch top papers from database for dynamic sitemap
  let paperPages: MetadataRoute.Sitemap = [];
  try {
    const supabase = await createClient();

    // Get most recently added papers (up to 1000 for sitemap)
    const { data: papers } = await supabase
      .from('papers')
      .select('id, published_at')
      .order('first_seen_at', { ascending: false })
      .limit(1000);

    if (papers && papers.length > 0) {
      paperPages = papers.map(paper => ({
        url: `${baseUrl}/paper/${paper.id}`,
        lastModified: paper.published_at ? new Date(paper.published_at) : currentDate,
        changeFrequency: 'monthly' as const,
        priority: 0.6,
      }));

      console.log(`[Sitemap] Added ${paperPages.length} paper pages to sitemap`);
    }
  } catch (error) {
    console.error('[Sitemap] Error fetching papers:', error);
    // Continue with static pages even if paper fetch fails
  }

  return [...staticPages, ...paperPages];
}
