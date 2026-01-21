import { MetadataRoute } from 'next';
import { createClient } from '@/lib/supabase/server';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = 'https://paperswipe.co';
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

  // Fetch top works from database for dynamic sitemap
  let paperPages: MetadataRoute.Sitemap = [];
  try {
    const supabase = await createClient();

    // Get most recently added works (up to 1000 for sitemap)
    const { data: works } = await supabase
      .from('works')
      .select('id, publication_date')
      .order('created_at', { ascending: false })
      .limit(1000);

    if (works && works.length > 0) {
      paperPages = works.map(work => ({
        url: `${baseUrl}/paper/${work.id}`,
        lastModified: work.publication_date ? new Date(work.publication_date) : currentDate,
        changeFrequency: 'monthly' as const,
        priority: 0.6,
      }));

      console.log(`[Sitemap] Added ${paperPages.length} paper pages to sitemap`);
    }
  } catch (error) {
    console.error('[Sitemap] Error fetching works:', error);
    // Continue with static pages even if work fetch fails
  }

  return [...staticPages, ...paperPages];
}
