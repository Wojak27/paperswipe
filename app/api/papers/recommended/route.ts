import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getRecommendedPapers } from "@/lib/discovery";
import { deduplicatePapers } from "@/lib/recs";

export const runtime = "edge";

interface RecommendedCursor {
  offset: number;
}

/**
 * GET /api/papers/recommended
 *
 * Fetches papers for RECOMMENDED feed using OpenAlex Native Discovery (Topics + Related Works)
 * Requires authentication and project selection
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
  let cursorOffset = 0;
  if (cursorParam) {
    try {
      cursorOffset = parseInt(cursorParam, 10);
      if (isNaN(cursorOffset)) cursorOffset = 0;
    } catch (e) {
      console.error("[Recommended] Error decoding cursor:", e);
    }
  }

  console.log(`[Recommended] Fetching papers for project ${projectId}, offset: ${cursorOffset}`);

  try {
    // 1. Get Recommendations from Discovery Service
    const { papers, nextCursorString } = await getRecommendedPapers(projectId, user.id, cursorOffset);

    // 2. Filter excluded (already interacted)
    // Note: Ideally discovery service should handle this, but for now we filter post-fetch for safety
    const { data: interactions } = await supabase
      .from("work_interactions")
      .select("work_id")
      .eq("user_id", user.id)
      .in("action", ["hot", "bookmark", "skip"]);

    const excludedIds = new Set(interactions?.map((i) => i.work_id) || []);

    // Filter and deduplicate
    const filteredPapers = papers.filter((p) => !excludedIds.has(p.id));
    const finalItems = deduplicatePapers(filteredPapers);

    return NextResponse.json({
      items: finalItems,
      nextCursor: nextCursorString, // Simple offset string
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

