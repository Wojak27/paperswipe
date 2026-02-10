import { Metadata } from 'next';
import SourcePageClient from './SourcePageClient';
import type { Source } from './SourcePageClient';

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

async function getSource(id: string): Promise<Source | null> {
  try {
    const shortId = id.replace('https://openalex.org/', '');
    const res = await fetch(`${BASE_URL}/api/entities/source/${shortId}`, {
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
    const res = await fetch(`${BASE_URL}/api/entities/source/${shortId}/works?page=1&per_page=50`, {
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
  const source = await getSource(id);

  if (!source) {
    return { title: 'Source Not Found' };
  }

  const typeLabel = source.type ? source.type.charAt(0).toUpperCase() + source.type.slice(1) : 'Venue';
  const description = `Browse ${source.worksCount?.toLocaleString()} papers from ${source.displayName}. ${source.citedByCount?.toLocaleString()} total citations.${source.isOa ? ' Open Access.' : ''}`;

  // Build OG image URL
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://paperswipe.co';
  const ogImageUrl = new URL('/api/og/venue', baseUrl);
  ogImageUrl.searchParams.set('name', source.displayName);
  ogImageUrl.searchParams.set('type', typeLabel);
  ogImageUrl.searchParams.set('works', source.worksCount?.toString() || '0');
  ogImageUrl.searchParams.set('citations', source.citedByCount?.toString() || '0');
  if (source.isOa) {
    ogImageUrl.searchParams.set('oa', 'true');
  }

  return {
    title: `${source.displayName} — ${typeLabel}`,
    description,
    alternates: {
      canonical: `${baseUrl}/source/${id}`,
    },
    openGraph: {
      title: `${source.displayName} | PaperSwipe`,
      description,
      url: `${baseUrl}/source/${id}`,
      type: 'website',
      images: [
        {
          url: ogImageUrl.toString(),
          width: 1200,
          height: 630,
          alt: `${source.displayName} - ${typeLabel} on PaperSwipe`,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${source.displayName} | PaperSwipe`,
      description,
      images: [ogImageUrl.toString()],
    },
    robots: { index: false, follow: false },
  };
}

export default async function SourcePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [source, worksData] = await Promise.all([getSource(id), getWorks(id)]);

  return (
    <SourcePageClient
      sourceId={id}
      initialData={{
        source,
        works: worksData.works,
        totalPages: worksData.meta.totalPages,
        totalCount: worksData.meta.count,
      }}
    />
  );
}
