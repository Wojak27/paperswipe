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

  return {
    title: `${topic.displayName} — Research Topic`,
    description,
    alternates: {
      canonical: `/topic/${id}`,
    },
    openGraph: {
      title: `${topic.displayName} | PaperSwipe`,
      description,
      url: `https://paperswipe.co/topic/${id}`,
      type: 'website',
    },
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
