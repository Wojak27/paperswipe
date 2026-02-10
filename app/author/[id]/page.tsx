import { Metadata } from 'next';
import AuthorPageClient from './AuthorPageClient';
import type { Author } from './AuthorPageClient';

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

async function getAuthor(id: string): Promise<Author | null> {
  try {
    const shortId = id.replace('https://openalex.org/', '');
    const res = await fetch(`${BASE_URL}/api/entities/author/${shortId}`, {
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
    const res = await fetch(`${BASE_URL}/api/entities/author/${shortId}/works?page=1&per_page=25`, {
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
  const author = await getAuthor(id);

  if (!author) {
    return { title: 'Author Not Found' };
  }

  const affiliationNames = author.affiliations
    ?.map((a) => a.institution)
    .filter(Boolean) || [];
  const affiliationText = affiliationNames.length > 0
    ? ` — ${affiliationNames.join(', ')}`
    : author.lastKnownInstitution
      ? ` at ${author.lastKnownInstitution}`
      : '';
  const description = `Browse ${author.worksCount?.toLocaleString()} papers by ${author.displayName}${affiliationText}. ${author.citedByCount?.toLocaleString()} total citations.`;

  // Build OG image URL
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://paperswipe.co';
  const ogImageUrl = new URL('/api/og/author', baseUrl);
  ogImageUrl.searchParams.set('name', author.displayName);
  if (author.lastKnownInstitution) {
    ogImageUrl.searchParams.set('institution', author.lastKnownInstitution);
  }
  ogImageUrl.searchParams.set('works', author.worksCount?.toString() || '0');
  ogImageUrl.searchParams.set('citations', author.citedByCount?.toString() || '0');

  return {
    title: `${author.displayName} — Researcher`,
    description,
    alternates: {
      canonical: `${baseUrl}/author/${id}`,
    },
    openGraph: {
      title: `${author.displayName} | PaperSwipe`,
      description,
      url: `${baseUrl}/author/${id}`,
      type: 'profile',
      images: [
        {
          url: ogImageUrl.toString(),
          width: 1200,
          height: 630,
          alt: `${author.displayName} - Researcher Profile on PaperSwipe`,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${author.displayName} | PaperSwipe`,
      description,
      images: [ogImageUrl.toString()],
    },
    robots: { index: false, follow: false },
  };
}

export default async function AuthorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [author, worksData] = await Promise.all([getAuthor(id), getWorks(id)]);

  return (
    <AuthorPageClient
      authorId={id}
      initialData={{
        author,
        works: worksData.works,
        totalPages: worksData.meta.totalPages,
        totalCount: worksData.meta.count,
      }}
    />
  );
}
