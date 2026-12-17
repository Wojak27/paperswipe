import type { OpenAlexPaper } from "@/lib/openalex";
import { convertOpenAlexToPaper } from "@/lib/papers";

async function searchOpenAlex(query: string) {
  const params = new URLSearchParams({
    search: query.trim().slice(0, 240),
    filter: "is_retracted:false,has_abstract:true",
    select: "id,title,publication_year,authorships,abstract_inverted_index",
    per_page: "6",
  });
  if (process.env.OPENALEX_API_KEY) params.set("api_key", process.env.OPENALEX_API_KEY);
  if (process.env.OPENALEX_EMAIL) params.set("mailto", process.env.OPENALEX_EMAIL);

  const response = await fetch(`https://api.openalex.org/works?${params}`, {
    signal: AbortSignal.timeout(10000), cache: "no-store",
  });
  if (!response.ok) throw new Error("OpenAlex search unavailable");
  const { results } = await response.json() as { results: OpenAlexPaper[] };
  return results.map(work => ({
    title: work.title,
    year: work.publication_year,
    authors: work.authorships?.slice(0, 3).map(a => a.author?.display_name),
    url: work.id,
    abstract: convertOpenAlexToPaper(work).abstract.slice(0, 1500),
  }));
}

type Database = Awaited<ReturnType<typeof import("@/lib/supabase/server").createClient>>;

export async function searchLiterature(query: string, db?: Database, fallbackTerms?: string[]) {
  try {
    return { source: "OpenAlex", works: await searchOpenAlex(query) };
  } catch (error) {
    if (!db) throw error;
    const { data, error: lookupError } = await db.from("works")
      .select("id,title,publication_year,abstract")
      .like("id", "W%")
      .eq("is_retracted", false)
      .textSearch("title", fallbackTerms ? fallbackTerms.join(" OR ") : query.trim().slice(0, 240),
        { type: fallbackTerms ? "websearch" : "plain", config: "english" })
      .order("cited_by_count", { ascending: false })
      .limit(fallbackTerms ? 60 : 6);
    if (lookupError || !data) throw error;
    return {
      source: "PaperSwipe",
      works: data.filter(work => /^W\d+$/.test(work.id)).map(work => ({
        title: work.title,
        year: work.publication_year,
        url: `https://openalex.org/${work.id}`,
        abstract: work.abstract?.slice(0, 1500) ?? "",
      })),
    };
  }
}
