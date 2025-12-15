import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCachedOrGenerateQueries } from "@/lib/arxiv-query-generator";
import { fetchRecentByCategoriesPaginated } from "@/lib/papers";
import { deduplicatePapers } from "@/lib/recs";

export const runtime = "edge";

interface RecommendedCursor {
  queryIndex: number;
  offset: number;
  shownIds: string[];
}

/**
 * GET /api/papers/recommended
 *
 * Fetches papers for RECOMMENDED feed using LLM-generated queries
 * Requires authentication and project selection
 *
 * Query params:
 * - projectId: UUID of the project to base recommendations on
 * - cursor: Base64-encoded JSON cursor for pagination
 * - cats: Optional comma-separated category filter
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();

  // Authenticate user
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const searchParams = request.nextUrl.searchParams;
  const projectId = searchParams.get("projectId");
  const cursorParam = searchParams.get("cursor");
  const catsParam = searchParams.get("cats");

  if (!projectId) {
    return NextResponse.json({ error: "projectId required" }, { status: 400 });
  }

  // Verify project belongs to user
  const { data: project, error: projectError } = await supabase
    .from("projects")
    .select("id, name")
    .eq("id", projectId)
    .eq("user_id", user.id)
    .single();

  if (projectError || !project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  // Parse cursor
  let cursor: RecommendedCursor = {
    queryIndex: 0,
    offset: 0,
    shownIds: [],
  };

  if (cursorParam) {
    try {
      const decoded = Buffer.from(cursorParam, "base64url").toString("utf-8");
      cursor = JSON.parse(decoded);
    } catch (e) {
      console.error("[Recommended] Error decoding cursor:", e);
    }
  }

  console.log(`[Recommended] Fetching papers for project ${projectId}, cursor:`, cursor);

  try {
    // Get or generate queries for this project
    const queries = await getCachedOrGenerateQueries(projectId, user.id);

    if (queries.length === 0) {
      return NextResponse.json({
        items: [],
        nextCursor: null,
        message: "No queries could be generated. Add more papers to your project.",
      });
    }

    console.log(`[Recommended] Using ${queries.length} queries, starting at index ${cursor.queryIndex}`);

    // Get excluded paper IDs (already interacted)
    const { data: interactions } = await supabase
      .from("interactions")
      .select("paper_id")
      .eq("user_id", user.id)
      .in("action", ["hot", "bookmark", "skip"]);

    const excludedIds = new Set([
      ...cursor.shownIds,
      ...(interactions?.map((i) => i.paper_id) || []),
    ]);

    // Try to fetch papers from current query
    const currentQuery = queries[cursor.queryIndex];
    let papers = await fetchPapersForQuery(currentQuery, cursor.offset, catsParam);

    // Filter excluded
    papers = papers.filter((p) => !excludedIds.has(p.id));

    // If we got enough papers (20), return them
    if (papers.length >= 20) {
      const items = papers.slice(0, 20);
      const newShownIds = [...cursor.shownIds, ...items.map((p) => p.id)];

      const nextCursor: RecommendedCursor = {
        queryIndex: cursor.queryIndex,
        offset: cursor.offset + 20,
        shownIds: newShownIds,
      };

      return NextResponse.json({
        items,
        nextCursor: encodeCursor(nextCursor),
        projectId,
        projectName: project.name,
      });
    }

    // Not enough papers, try next query
    const nextQueryIndex = (cursor.queryIndex + 1) % queries.length;

    // If we've cycled through all queries, we're done
    if (nextQueryIndex <= cursor.queryIndex && cursor.offset > 0) {
      return NextResponse.json({
        items: papers, // Return whatever we have
        nextCursor: null,
        projectId,
        projectName: project.name,
        message: "No more papers available. Try again later for new papers.",
      });
    }

    // Fetch from next query
    const nextQuery = queries[nextQueryIndex];
    let morePapers = await fetchPapersForQuery(nextQuery, 0, catsParam);
    morePapers = morePapers.filter((p) => !excludedIds.has(p.id));

    const allPapers = [...papers, ...morePapers];
    const items = deduplicatePapers(allPapers).slice(0, 20);
    const newShownIds = [...cursor.shownIds, ...items.map((p) => p.id)];

    const nextCursor: RecommendedCursor = {
      queryIndex: nextQueryIndex,
      offset: 20,
      shownIds: newShownIds,
    };

    return NextResponse.json({
      items,
      nextCursor: items.length > 0 ? encodeCursor(nextCursor) : null,
      projectId,
      projectName: project.name,
    });
  } catch (error) {
    console.error("[Recommended] Error:", error);
    return NextResponse.json(
      { error: "Failed to fetch recommended papers" },
      { status: 500 }
    );
  }
}

/**
 * Fetch papers from arXiv using a query string
 */
async function fetchPapersForQuery(
  query: string,
  offset: number,
  categoriesFilter: string | null
): Promise<any[]> {
  console.log(`[Recommended] Fetching papers for query "${query}" at offset ${offset}`);

  // Parse the query to extract categories if it uses cat: syntax
  const catMatch = query.match(/cat:([a-zA-Z.]+)/);
  let categories: string[] = [];

  if (catMatch) {
    categories = [catMatch[1]];
  } else if (categoriesFilter) {
    categories = categoriesFilter.split(",");
  } else {
    // Default to AI/ML categories
    categories = ["cs.AI", "cs.LG"];
  }

  // For now, use category-based fetching
  // TODO: Enhance to support full arXiv query syntax
  let papers = await fetchRecentByCategoriesPaginated(
    categories,
    20,
    offset
  );

  // Filter by date manually (last 30 days)
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  papers = papers.filter(p => new Date(p.published_at) >= thirtyDaysAgo);

  return papers;
}

/**
 * Encode cursor to base64url
 */
function encodeCursor(cursor: RecommendedCursor): string {
  const json = JSON.stringify(cursor);
  return Buffer.from(json, "utf-8").toString("base64url");
}
