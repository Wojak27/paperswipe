import { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const baseUrl = 'https://paperswipe.co';

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/paper/',
          '/author/',
          '/venue/',
          '/source/',
          '/topic/',
          '/works/',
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
