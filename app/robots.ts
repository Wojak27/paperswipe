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
          '/me/settings',
          '/paper/',
          '/author/',
          '/source/',
          '/topic/',
        ],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
