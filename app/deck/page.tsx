import { Suspense } from 'react';
import Deck from '@/components/Deck';
import { ArxivPaper } from '@/lib/arxiv';

async function getDeckPapers(searchParams: { cats?: string; seeds?: string }): Promise<ArxivPaper[]> {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

  const params = new URLSearchParams();

  // Use NEW mode unless seeds are provided
  // When seeds are provided, the API will generate queries from them
  if (!searchParams.seeds) {
    params.set('mode', 'new');
  }

  if (searchParams.cats) params.set('cats', searchParams.cats);
  if (searchParams.seeds) params.set('seeds', searchParams.seeds);

  try {
    const response = await fetch(`${baseUrl}/api/papers?${params.toString()}`, {
      next: { revalidate: 120 },
    });

    if (!response.ok) {
      console.error('Failed to fetch papers:', response.status);
      return [];
    }

    const data = await response.json();
    return data.items || [];
  } catch (error) {
    console.error('Error fetching papers:', error);
    return [];
  }
}

export default async function DeckPage({
  searchParams,
}: {
  searchParams: Promise<{ cats?: string; seeds?: string }>;
}) {
  const params = await searchParams;
  const papers = await getDeckPapers(params);

  if (papers.length === 0) {
    return (
      <div className="container mx-auto px-4 py-12 text-center">
        <h1 className="text-2xl font-bold mb-4">No papers found</h1>
        <p className="text-muted-foreground">
          Try selecting different categories or seed papers.
        </p>
      </div>
    );
  }

  return (
    <div className="h-[calc(100vh-3.5rem)]">
      <Deck initialPapers={papers} />
    </div>
  );
}
