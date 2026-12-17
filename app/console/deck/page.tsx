import DeckTabs from "@/components/swipe-deck/DeckTabs";
import DeckLoader from "@/components/swipe-deck/DeckLoader";
import { DBPaper } from "@/lib/papers";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Discover Research Papers",
  description: "Swipe through curated research papers with AI-powered recommendations. Discover, save, and organize academic papers from arXiv with an intuitive swipe interface.",
  keywords: [
    "research papers",
    "arxiv app",
    "paper discovery",
    "academic research",
    "AI recommendations",
    "swipe papers",
    "research organization",
  ],
  openGraph: {
    title: "Discover Research Papers | PaperSwipe",
    description: "Swipe through curated research papers with AI-powered recommendations. Find your next breakthrough paper.",
    url: "https://paperswipe.co/console/deck",
    siteName: "PaperSwipe",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Discover Research Papers",
    description: "Swipe through curated research papers with AI-powered recommendations.",
    creator: "@paperswipe",
  },
};

async function getDeckQueries(searchParams: {
  cats?: string;
  seeds?: string;
  query?: string;
  queries?: string;
  authors?: string;
  topics?: string;
  works?: string;
  keywords?: string;
  sortBy?: "relevance" | "date" | "citations";
  mode?: "new" | "relevant" | "citations";
}): Promise<{ queries: string[]; sortBy?: "relevance" | "date" | "citations" } | { papers: DBPaper[] }> {
  const { query, queries, mode, authors, topics, works, keywords } = searchParams;

  const hasStructuredParams = authors || topics || works || keywords;

  // If queries are provided, return them for client-side smart loading
  if (query || queries || hasStructuredParams) {
    let queryList: string[] = [];

    if (queries) {
      try {
        queryList = JSON.parse(decodeURIComponent(queries));
      } catch (error) {
        console.error("Failed to parse queries:", error);
        queryList = [];
      }
    } else if (query) {
      queryList = [decodeURIComponent(query)];
    } else if (hasStructuredParams) {
       // Parse structured params
       if (authors) authors.split(',').forEach(id => queryList.push(`author:${id}`));
       if (topics) topics.split(',').forEach(id => queryList.push(`topic:${id}`));
       if (works) works.split(',').forEach(id => queryList.push(`related_to:${id}`));
       if (keywords) keywords.split(',').forEach(kw => queryList.push(kw));
    }

    // Determine sortBy based on mode
    const sortBy = mode === "citations" ? "citations" : mode === "relevant" ? "citations" : "date";

    console.log("[Deck] Using smart loader with queries:", queryList, "sortBy:", sortBy);

    return { queries: queryList, sortBy };
  }

  // Fallback: return empty papers array for non-query mode
  return { papers: [] };
}

export default async function DeckPage({
  searchParams,
}: {
  searchParams: Promise<{
    cats?: string;
    seeds?: string;
    query?: string;
    queries?: string;
    authors?: string;
    topics?: string;
    works?: string;
    keywords?: string;
    sortBy?: "relevance" | "date" | "citations";
    mode?: "new" | "relevant" | "citations";
  }>;
}) {
  const params = await searchParams;
  const result = await getDeckQueries(params);

  const hasQueries = !!(params.query || params.queries || params.authors || params.topics || params.works || params.keywords);

  return (
    <div className="h-[calc(100dvh-var(--header-offset,3.5rem))] md:group-data-[chromeless=true]/deck:h-[calc(100dvh-var(--header-top,0px))] flex flex-col">
      {/* Deck Tabs Header */}
      <DeckTabs hasQueries={hasQueries} />

      {/* Deck Content - only show if we have queries */}
      {hasQueries && (
        <>
          {'queries' in result && result.queries.length > 0 ? (
            <DeckLoader
              queries={result.queries}
              sortBy={result.sortBy || 'relevance'}
            />
          ) : (
            <div className="flex-1 overflow-hidden">
              <div className="container mx-auto px-4 py-12 text-center">
                <h1 className="text-2xl font-bold mb-4">No papers found</h1>
                <p className="text-muted-foreground">
                  Try using the chatbot to create a deck with papers you're
                  interested in.
                </p>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
