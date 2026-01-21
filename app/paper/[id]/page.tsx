import { DBPaper } from '@/lib/papers';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { Metadata } from 'next';
import PaperPageClient from '@/components/PaperPageClient';
import { createClient } from '@/lib/supabase/server';

async function getPaper(id: string): Promise<DBPaper | null> {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

  try {
    const response = await fetch(`${baseUrl}/api/paper/${id}`, {
      next: { revalidate: 3600 },
    });

    if (!response.ok) {
      return null;
    }

    return await response.json();
  } catch (error) {
    console.error('Error fetching paper:', error);
    return null;
  }
}

/**
 * Generate static params for all papers in the database
 * This pre-renders all paper pages at build time for optimal SEO and performance
 */
export async function generateStaticParams() {
  try {
    const supabase = await createClient();

    // Fetch all work IDs from the database (using short OpenAlex IDs)
    const { data: works, error } = await supabase
      .from('works')
      .select('id')
      .limit(10000); // Fetch up to 10k works (covers current and future growth)

    if (error) {
      console.error('[Paper Pages] Error fetching works for static generation:', error);
      return [];
    }

    // Return array of params for each work (IDs are short format like W2741809807)
    return works?.map(work => ({
      id: work.id,
    })) ?? [];
  } catch (error) {
    console.error('[Paper Pages] Error generating static params:', error);
    return [];
  }
}

/**
 * Configuration for static generation and incremental static regeneration
 * - dynamicParams: true allows new papers to be generated on-demand
 * - revalidate: 3600 (1 hour) regenerates papers periodically for updated content
 */
export const dynamicParams = true; // Allow on-demand ISR for papers not in generateStaticParams
export const revalidate = 3600; // Revalidate every 1 hour for updated metadata

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const paper = await getPaper(id);

  if (!paper) {
    return {
      title: 'Paper Not Found',
      description: 'The requested research paper could not be found.',
    };
  }

  // Create a concise description from abstract (first 160 chars)
  const description = paper.abstract.length > 157
    ? paper.abstract.substring(0, 157) + '...'
    : paper.abstract;

  // Format authors for display
  const authorsText = paper.authorships.slice(0, 3).join(', ') +
    (paper.authorships.length > 3 ? ` et al.` : '');

  return {
    title: paper.title,
    description,
    keywords: [
      ...paper.topics.map(topic => topic.display_name),
      'arxiv',
      'research paper',
      'academic paper',
      ...paper.authorships.map(authorship => authorship.author.display_name).slice(0, 5),
    ],
    authors: paper.authorships.map(authorship => ({ name: authorship.author.display_name })),
    openGraph: {
      title: paper.title,
      description,
      type: 'article',
      publishedTime: paper.publication_date,
      authors: paper.authorships.map(authorship => authorship.author.display_name),
      tags: paper.topics.map(topic => topic.display_name),
      url: `${process.env.NEXT_PUBLIC_APP_URL}/paper/${id}`,
      siteName: 'PaperSwipe',
    },
    twitter: {
      card: 'summary_large_image',
      title: paper.title,
      description,
      creator: '@paperswipe',
    },
    alternates: {
      canonical: `https://paperswipe.co/paper/${id}`,
    },
    other: {
      'article:author': authorsText,
      'article:published_time': paper.publication_date,
      'article:tag': paper.topics.map(topic => topic.display_name).join(', '),
    },
  };
}

export default async function PaperPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const paper = await getPaper(id);

  if (!paper) {
    return (
      <div className="container mx-auto px-4 py-12 text-center">
        <h1 className="text-2xl font-bold mb-4">Paper not found</h1>
        <Button asChild>
          <Link href="/">Go home</Link>
        </Button>
      </div>
    );
  }

  // Article JSON-LD Schema
  const articleSchema = {
    '@context': 'https://schema.org',
    '@type': 'ScholarlyArticle',
    headline: paper.title,
    abstract: paper.abstract,
    author: paper.authorships.map(authorship => ({
      '@type': 'Person',
      name: authorship.author.display_name,
    })),
    datePublished: paper.publication_date,
    publisher: {
      '@type': 'Organization',
      name: 'arXiv',
      url: 'https://arxiv.org',
    },
    about: paper.topics.map(topic => ({
      '@type': 'DefinedTerm',
      name: topic.display_name,
      inDefinedTermSet: 'arXiv categories',
    })),
    url: `https://paperswipe.co/paper/${paper.id}`,
    sameAs: paper,
    encoding: {
      '@type': 'MediaObject',
      contentUrl: paper.primary_location?.landing_page_url ,
      encodingFormat: 'application/pdf',
    },
    identifier: {
      '@type': 'PropertyValue',
      value: paper.id,
    },
  };

  return (
    <div className="flex flex-col min-h-screen">
      {/* Article Schema */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleSchema) }}
      />

      <main className="flex-1 container mx-auto px-4 py-8 max-w-4xl">
        <article className="space-y-6">
          {/* Title */}
          <h1 className="text-3xl md:text-4xl font-bold">{paper.title}</h1>

          {/* Client-side interactive features */}
          <PaperPageClient paper={paper} />
        </article>
      </main>

      {/* Footer */}
      <footer className="border-t border-border bg-background mt-auto">
        <div className="container mx-auto px-4 py-8 max-w-4xl">
          <div className="flex flex-col items-center gap-6">
            {/* Links */}
            <div className="flex flex-wrap items-center justify-center gap-6 text-sm">
              <Link
                href="/faq"
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                FAQ
              </Link>
              <Link
                href="/privacy"
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                Privacy Policy
              </Link>
              <Link
                href="/terms"
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                Terms of Service
              </Link>
              <a
                href="mailto:support@paperswipe.com"
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                Contact
              </a>
            </div>

            {/* Copyright and disclaimer */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 text-sm text-muted-foreground text-center">
              <p>
                © {new Date().getFullYear()} PaperSwipe • Fast research triage
              </p>
              <span className="hidden sm:inline">•</span>
              <p className="max-w-md text-xs">
                This product uses the OpenAlex API but is not endorsed by OpenAlex.
                All rights to papers remain with their authors and publishers.
              </p>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
