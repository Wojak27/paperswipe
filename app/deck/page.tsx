import DeckTabs from "@/components/DeckTabs";
import DeckLoader from "@/components/DeckLoader";
import { ArxivPaper, searchByKeyword } from "@/lib/arxiv";
import { deduplicatePapers } from "@/lib/recs";

async function getDeckPapers(searchParams: {
  cats?: string;
  seeds?: string;
  query?: string;
  queries?: string;
  sortBy?: "relevance" | "date";
}): Promise<ArxivPaper[]> {
  const { query, queries, sortBy = "relevance" } = searchParams;

  // If queries are provided, use them to fetch papers
  if (query || queries) {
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
    }

    console.log("[Deck] Fetching papers for queries:", queryList);

    // Fetch 5 papers per query
    const allPapers: ArxivPaper[] = [];
    for (const q of queryList) {
      try {
        const papers = await searchByKeyword(q, undefined, 5, 0);
        allPapers.push(...papers);
      } catch (error) {
        console.error(`Error fetching papers for query "${q}":`, error);
      }
    }

    // Deduplicate papers
    let dedupedPapers = deduplicatePapers(allPapers);

    // Sort by date if requested
    if (sortBy === "date") {
      dedupedPapers = dedupedPapers.sort((a, b) => {
        return (
          new Date(b.published_at).getTime() -
          new Date(a.published_at).getTime()
        );
      });
    }

    console.log(
      "[Deck] Fetched",
      dedupedPapers.length,
      "papers from",
      queryList.length,
      "queries"
    );

    return dedupedPapers;
  }

  // Fallback to existing category/seed-based fetching
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

  const params = new URLSearchParams();

  // Use NEW mode unless seeds are provided
  // When seeds are provided, the API will generate queries from them
  if (!searchParams.seeds) {
    params.set("mode", "new");
  }

  if (searchParams.cats) params.set("cats", searchParams.cats);
  if (searchParams.seeds) params.set("seeds", searchParams.seeds);

  try {
    const response = await fetch(`${baseUrl}/api/papers?${params.toString()}`, {
      next: { revalidate: 120 },
    });

    if (!response.ok) {
      console.error("Failed to fetch papers:", response.status);
      return [];
    }

    const data = await response.json();
    return data.items || [];
  } catch (error) {
    console.error("Error fetching papers:", error);
    return [];
  }
}

export default async function DeckPage({
  searchParams,
}: {
  searchParams: Promise<{
    cats?: string;
    seeds?: string;
    query?: string;
    queries?: string;
    sortBy?: "relevance" | "date";
  }>;
}) {
  const params = await searchParams;
  const papers = await getDeckPapers(params);

  const hasQueries = !!(params.query || params.queries);

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col">
      {/* Deck Tabs Header */}
      <DeckTabs hasQueries={hasQueries} />

      {/* Deck Content - only show if we have papers */}
      {hasQueries && (
        <>
          {papers.length === 0 ? (
            <div className="flex-1 overflow-hidden">
              <div className="container mx-auto px-4 py-12 text-center">
                <h1 className="text-2xl font-bold mb-4">No papers found</h1>
                <p className="text-muted-foreground">
                  Try using the chatbot to create a deck with papers you're
                  interested in.
                </p>
              </div>
            </div>
          ) : (
            <DeckLoader papers={papers} />
          )}
        </>
      )}
    </div>
  );
}
