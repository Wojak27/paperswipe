import { notFound } from 'next/navigation';
import { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import ReadingListClient from '@/components/ReadingListClient';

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

  return {
    title: `${data.readingList.name} - Reading List by ${authorName}`,
    description: `A curated collection of ${data.readingList.paperCount} academic papers`,
    openGraph: {
      title: data.readingList.name,
      description: `${data.readingList.paperCount} papers curated by ${authorName}`,
      type: 'article',
    },
    twitter: {
      card: 'summary',
      title: data.readingList.name,
      description: `${data.readingList.paperCount} papers curated by ${authorName}`,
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
