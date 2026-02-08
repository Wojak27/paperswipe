import { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const baseUrl = 'https://paperswipe.co';

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/api/',
          '/admin/',
          '/me/',
        ],
      },
      {
        // Special rule for Googlebot to ensure it indexes our valuable content
        userAgent: 'Googlebot',
        allow: [
          '/paper/',
          '/author/',
          '/source/',
          '/topic/',
          '/reading-list/',
          '/blog/',
          '/about',
          '/pricing',
          '/faq',
          '/leaderboard',
        ],
        disallow: [
          '/api/',
          '/admin/',
          '/me/',
        ],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl,
  };
}
