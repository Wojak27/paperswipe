import { DBPaper, transformWorkToDBPaper } from "@/lib/papers";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { Metadata } from "next";
import PaperPageClient from "@/components/paper-details/PaperPageClient";
import { cache } from "react";
import { getPublicClient } from "@/lib/supabase/public";
import { createClient as createServiceClient } from "@supabase/supabase-js";

/**
 * Query the works table directly instead of calling our own API route.
 *
 * `works` is publicly readable, so this uses the cookie-less client. The
 * cookie-based one calls `cookies()`, which made every paper page render on
 * demand: nothing was prerendered or cached, despite `revalidate` below.
 *
 * Wrapped in `cache` because generateMetadata and the page both need the paper;
 * this makes it one query per render instead of two.
 */
const getPaper = cache(async (id: string): Promise<DBPaper | null> => {
  try {
    const supabase = getPublicClient();
    const shortId = id.replace(/^https:\/\/openalex\.org\//, '');

    const { data: dbWork } = await supabase
      .from('works')
      .select('*')
      .eq('id', shortId)
      .single();

    if (!dbWork) return null;

    return transformWorkToDBPaper(dbWork);
  } catch (error) {
    console.error("Error fetching paper:", error);
    return null;
  }
});

// Papers prerendered at build time. Everything else is rendered on first visit
// and then cached (see dynamicParams / revalidate below), so the build does not
// grow with the size of the works table.
const MAX_PRERENDERED_PAPERS = 1000;

/**
 * Generate static params for the most-cited papers in the database.
 * These are pre-rendered at build time for optimal SEO and performance.
 */
export async function generateStaticParams() {
  try {
    // Use service client directly — no cookies/request context needed at build time
    const supabase = createServiceClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false } },
    );

    // Short OpenAlex IDs of the most-cited works
    const { data: works, error } = await supabase
      .from("works")
      .select("id")
      .order("cited_by_count", { ascending: false })
      .limit(MAX_PRERENDERED_PAPERS);

    if (error) {
      console.error(
        "[Paper Pages] Error fetching works for static generation:",
        error,
      );
      return [];
    }

    // Return array of params for each work (IDs are short format like W2741809807)
    return (
      works?.map((work) => ({
        id: work.id,
      })) ?? []
    );
  } catch (error) {
    console.error("[Paper Pages] Error generating static params:", error);
    return [];
  }
}

/**
 * Configuration for static generation and incremental static regeneration
 * - dynamicParams: true allows new papers to be generated on-demand
 * - revalidate: 86400 (24 hours) regenerates papers periodically for updated content
 */
export const dynamicParams = true; // Allow on-demand ISR for papers not in generateStaticParams
export const revalidate = 86400; // Revalidate every 24 hours for updated metadata

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const paper = await getPaper(id);

  if (!paper) {
    return {
      title: "Paper Not Found",
      description: "The requested research paper could not be found.",
    };
  }

  // Create a concise description from abstract (first 160 chars)
  const description =
    paper.abstract.length > 157
      ? paper.abstract.substring(0, 157) + "..."
      : paper.abstract;

  // Format authors for display
  const authorNames = paper.authorships
    .filter((a) => a.author?.display_name)
    .map((a) => a.author.display_name);
  const authorsText =
    authorNames.slice(0, 3).join(", ") +
    (authorNames.length > 3 ? ` et al.` : "");

  // Build OG image URL
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://paperswipe.co";
  const ogImageUrl = new URL("/api/og/paper", baseUrl);
  ogImageUrl.searchParams.set("title", paper.title);
  ogImageUrl.searchParams.set("authors", authorsText);
  if (paper.primary_location?.source?.display_name) {
    ogImageUrl.searchParams.set(
      "venue",
      paper.primary_location.source.display_name,
    );
  }
  if (paper.publication_date) {
    ogImageUrl.searchParams.set("year", paper.publication_date.split("-")[0]);
  }

  return {
    title: paper.title,
    description,
    keywords: [
      ...paper.topics.map((topic) => topic.display_name),
      "arxiv",
      "research paper",
      "academic paper",
      ...authorNames.slice(0, 5),
    ],
    authors: authorNames.map((name) => ({ name })),
    openGraph: {
      title: paper.title,
      description,
      type: "article",
      publishedTime: paper.publication_date,
      authors: authorNames,
      tags: paper.topics.map((topic) => topic.display_name),
      url: `${baseUrl}/paper/${id}`,
      siteName: "PaperSwipe",
      images: [
        {
          url: ogImageUrl.toString(),
          width: 1200,
          height: 630,
          alt: `${paper.title} - Research Paper on PaperSwipe`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: paper.title,
      description,
      images: [ogImageUrl.toString()],
    },
    alternates: {
      canonical: `${baseUrl}/paper/${id}`,
    },
    robots: { index: false, follow: false },
    other: {
      "article:author": authorsText,
      "article:published_time": paper.publication_date,
      "article:tag": paper.topics.map((topic) => topic.display_name).join(", "),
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
    "@context": "https://schema.org",
    "@type": "ScholarlyArticle",
    headline: paper.title,
    abstract: paper.abstract,
    author: paper.authorships.map((authorship) => ({
      "@type": "Person",
      name: authorship.author.display_name,
    })),
    datePublished: paper.publication_date,
    publisher: {
      "@type": "Organization",
      name: "arXiv",
      url: "https://arxiv.org",
    },
    about: paper.topics.map((topic) => ({
      "@type": "DefinedTerm",
      name: topic.display_name,
      inDefinedTermSet: "arXiv categories",
    })),
    url: `https://paperswipe.co/paper/${paper.id}`,
    sameAs: paper.primary_location?.landing_page_url || (paper.doi ? `https://doi.org/${paper.doi}` : undefined),
    encoding: {
      "@type": "MediaObject",
      contentUrl: paper.primary_location?.landing_page_url,
      encodingFormat: "application/pdf",
    },
    identifier: {
      "@type": "PropertyValue",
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

      <main className="flex-1 container mx-auto px-4 py-8 max-w-6xl">
        <article className="space-y-6">
          {/* Title */}
          <h1 className="text-3xl md:text-4xl font-bold" dangerouslySetInnerHTML={{ __html: paper.title }} />

          {/* Client-side interactive features */}
          <PaperPageClient paper={paper} />
        </article>
      </main>

      {/* Footer */}
      <footer className="border-t border-border bg-background mt-auto">
        <div className="container mx-auto px-4 py-8 max-w-6xl">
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
                This product uses the OpenAlex API but is not endorsed by
                OpenAlex. All rights to papers remain with their authors and
                publishers.
              </p>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
