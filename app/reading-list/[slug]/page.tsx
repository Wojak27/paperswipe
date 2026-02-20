import { notFound } from 'next/navigation';
import { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import ReadingListClient from '@/components/export-sharing/ReadingListClient';

interface ReadingListPageProps {
  params: { slug: string };
}

async function getReadingList(slug: string) {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  const res = await fetch(
    `${baseUrl}/api/reading-list/${slug}`,
    { cache: 'no-store' }
  );

  if (!res.ok) return null;
  return res.json();
}

export async function generateMetadata({ params }: ReadingListPageProps): Promise<Metadata> {
  const data = await getReadingList(params.slug);

  if (!data) {
    return { title: 'Reading List Not Found' };
  }

  const authorName = data.readingList.author.displayName || data.readingList.author.username;
  const listName = data.readingList.name;
  const paperCount = data.readingList.paperCount;
  const description = data.readingList.description
    ? `${data.readingList.description.slice(0, 140)}${data.readingList.description.length > 140 ? '...' : ''}`
    : `A curated reading list of ${paperCount} research papers by ${authorName} on PaperSwipe.`;
  const fullTitle = `${listName} — Reading List by ${authorName}`;

  return {
    title: fullTitle,
    description,
    alternates: {
      canonical: `/reading-list/${params.slug}`,
    },
    openGraph: {
      title: fullTitle,
      description,
      type: 'article',
      url: `https://paperswipe.co/reading-list/${params.slug}`,
    },
    twitter: {
      card: 'summary_large_image',
      title: fullTitle,
      description,
    },
  };
}

export default async function ReadingListPage({ params }: ReadingListPageProps) {
  const data = await getReadingList(params.slug);

  if (!data) {
    notFound();
  }

  // Check if user is authenticated
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const isAuthenticated = !!user;

  return <ReadingListClient data={data} isAuthenticated={isAuthenticated} />;
}
