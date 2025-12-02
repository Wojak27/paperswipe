import { ArxivPaper } from '@/lib/arxiv';
import { timeAgo } from '@/lib/time';
import { Button } from '@/components/ui/button';
import { ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { Metadata } from 'next';

async function getPaper(id: string): Promise<ArxivPaper | null> {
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
  const authorsText = paper.authors.slice(0, 3).join(', ') +
    (paper.authors.length > 3 ? ` et al.` : '');

  return {
    title: paper.title,
    description,
    keywords: [
      ...paper.categories,
      'arxiv',
      'research paper',
      'academic paper',
      ...paper.authors.slice(0, 5),
    ],
    authors: paper.authors.map(name => ({ name })),
    openGraph: {
      title: paper.title,
      description,
      type: 'article',
      publishedTime: paper.published_at,
      authors: paper.authors,
      tags: paper.categories,
      url: `https://paperswipe.com/paper/${id}`,
      siteName: 'PaperSwipe',
    },
    twitter: {
      card: 'summary_large_image',
      title: paper.title,
      description,
      creator: '@paperswipe',
    },
    alternates: {
      canonical: `https://paperswipe.com/paper/${id}`,
    },
    other: {
      'article:author': authorsText,
      'article:published_time': paper.published_at,
      'article:tag': paper.categories.join(', '),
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
    author: paper.authors.map(name => ({
      '@type': 'Person',
      name,
    })),
    datePublished: paper.published_at,
    publisher: {
      '@type': 'Organization',
      name: 'arXiv',
      url: 'https://arxiv.org',
    },
    about: paper.categories.map(cat => ({
      '@type': 'DefinedTerm',
      name: cat,
      inDefinedTermSet: 'arXiv categories',
    })),
    url: `https://paperswipe.com/paper/${paper.id}`,
    sameAs: paper.abs_url,
    encoding: {
      '@type': 'MediaObject',
      contentUrl: paper.pdf_url,
      encodingFormat: 'application/pdf',
    },
    identifier: {
      '@type': 'PropertyValue',
      propertyID: 'arXiv',
      value: paper.id,
    },
  };

  return (
    <>
      {/* Article Schema */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleSchema) }}
      />

      <div className="container mx-auto px-4 py-8 max-w-4xl">
        <article className="space-y-6">
          {/* Title */}
          <h1 className="text-3xl md:text-4xl font-bold">{paper.title}</h1>

          {/* Meta */}
          <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
            <span>Published {timeAgo(paper.published_at)}</span>
            <span>Version {paper.version}</span>
            <span>arXiv:{paper.id}</span>
          </div>

          {/* Authors */}
          <div>
            <h2 className="font-semibold mb-2">Authors</h2>
            <p className="text-muted-foreground">{paper.authors.join(', ')}</p>
          </div>

          {/* Categories */}
          <div>
            <h2 className="font-semibold mb-2">Categories</h2>
            <div className="flex flex-wrap gap-2">
              {paper.categories.map((cat) => (
                <span
                  key={cat}
                  className="px-3 py-1 bg-secondary text-secondary-foreground text-sm rounded-full"
                >
                  {cat}
                </span>
              ))}
            </div>
          </div>

          {/* Abstract */}
          <div>
            <h2 className="font-semibold mb-2">Abstract</h2>
            <p className="text-muted-foreground leading-relaxed">{paper.abstract}</p>
          </div>

          {/* Links */}
          <div className="flex gap-3 pt-4">
            <Button asChild size="lg">
              <a href={paper.pdf_url} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="w-4 h-4 mr-2" />
                View PDF
              </a>
            </Button>
            <Button asChild variant="outline" size="lg">
              <a href={paper.abs_url} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="w-4 h-4 mr-2" />
                arXiv Page
              </a>
            </Button>
          </div>
        </article>
      </div>
    </>
  );
}
