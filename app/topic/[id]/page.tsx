import { Metadata } from 'next';
import TopicPageClient from './TopicPageClient';
import type { Topic } from './TopicPageClient';

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

async function getTopic(id: string): Promise<Topic | null> {
  try {
    const shortId = id.replace('https://openalex.org/', '');
    const res = await fetch(`${BASE_URL}/api/entities/topic/${shortId}`, {
      next: { revalidate: 3600 },
    });
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

async function getWorks(id: string) {
  try {
    const shortId = id.replace('https://openalex.org/', '');
    const res = await fetch(`${BASE_URL}/api/entities/topic/${shortId}/works?page=1&per_page=25`, {
      next: { revalidate: 3600 },
    });
    if (!res.ok) return { works: [], meta: { totalPages: 1, count: 0 } };
    return res.json();
  } catch {
    return { works: [], meta: { totalPages: 1, count: 0 } };
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const topic = await getTopic(id);

  if (!topic) {
    return { title: 'Topic Not Found' };
  }

  const description = topic.description
    ? `${topic.description.slice(0, 140)}${topic.description.length > 140 ? '...' : ''}`
    : `Browse ${topic.worksCount?.toLocaleString()} research papers on ${topic.displayName}. ${topic.citedByCount?.toLocaleString()} total citations.`;

  // Build OG image URL
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://paperswipe.co';
  const ogImageUrl = new URL('/api/og/topic', baseUrl);
  ogImageUrl.searchParams.set('name', topic.displayName);
  ogImageUrl.searchParams.set('works', topic.worksCount?.toString() || '0');
  ogImageUrl.searchParams.set('citations', topic.citedByCount?.toString() || '0');

  return {
    title: `${topic.displayName} — Research Topic`,
    description,
    alternates: {
      canonical: `${baseUrl}/topic/${id}`,
    },
    openGraph: {
      title: `${topic.displayName} | PaperSwipe`,
      description,
      url: `${baseUrl}/topic/${id}`,
      type: 'website',
      images: [
        {
          url: ogImageUrl.toString(),
          width: 1200,
          height: 630,
          alt: `${topic.displayName} - Research Topic on PaperSwipe`,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${topic.displayName} | PaperSwipe`,
      description,
      images: [ogImageUrl.toString()],
    },
    robots: { index: false, follow: false },
  };
}

export default async function TopicPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [topic, worksData] = await Promise.all([getTopic(id), getWorks(id)]);

  return (
    <TopicPageClient
      topicId={id}
      initialData={{
        topic,
        works: worksData.works,
        totalPages: worksData.meta.totalPages,
        totalCount: worksData.meta.count,
      }}
    />
  );
}
