import DeckTabs from "@/components/DeckTabs";
import DeckSmartLoader from "@/components/DeckSmartLoader";
import { ArxivPaper } from "@/lib/arxiv";

async function getDeckQueries(searchParams: {
  cats?: string;
  seeds?: string;
  query?: string;
  queries?: string;
  sortBy?: "relevance" | "date";
  mode?: "new" | "relevant";
}): Promise<{ queries: string[]; sortBy?: "relevance" | "date" } | { papers: ArxivPaper[] }> {
  const { query, queries, mode } = searchParams;

  // If queries are provided, return them for client-side smart loading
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

    // Determine sortBy based on mode
    const sortBy = mode === "relevant" ? "relevance" : "date";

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
    sortBy?: "relevance" | "date";
    mode?: "new" | "relevant";
  }>;
}) {
  const params = await searchParams;
  const result = await getDeckQueries(params);

  const hasQueries = !!(params.query || params.queries);

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col">
      {/* Deck Tabs Header */}
      <DeckTabs hasQueries={hasQueries} />

      {/* Deck Content - only show if we have queries */}
      {hasQueries && (
        <>
          {'queries' in result && result.queries.length > 0 ? (
            <DeckSmartLoader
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
