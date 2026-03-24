import { redirect, notFound } from "next/navigation";
import { Metadata } from "next";
import { createClient, getAdminClient } from "@/lib/supabase/server";
import ProjectDetailContent from "@/components/project-management/ProjectDetailContent";
import { DBPaper, transformWorkToDBPaper, fetchById } from "@/lib/papers";

export async function generateMetadata({
  params,
}: {
  params: { id: string };
}): Promise<Metadata> {
  const supabase = await createClient();
  const { data: project } = await supabase
    .from("projects")
    .select("name")
    .eq("id", params.id)
    .single();

  return {
    title: project?.name ? `Project: ${project.name}` : "Project",
  };
}

interface ProjectWork {
  work_id: string;
  added_at: string;
  works: DBPaper;
}

export interface ProjectPaper extends DBPaper {
  added_at?: string;
}

export default async function ProjectDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/");
  }

  // Fetch project details including is_public and slug for reading list feature
  const { data: project, error: projectError } = await supabase
    .from("projects")
    .select(
      "id, name, is_default, is_public, slug, created_at, sort_preference",
    )
    .eq("id", params.id)
    .eq("user_id", user.id)
    .single();

  if (projectError || !project) {
    notFound();
  }

  // Fetch papers in this project with full work details
  // Use * to get all columns including openalex_data for complete paper info
  const { data: projectWorks } = await supabase
    .from("project_works")
    .select(
      `
      work_id,
      added_at,
      works (*)
    `,
    )
    .eq("project_id", params.id)
    .order("added_at", { ascending: false });

  // Transform works to DBPaper format (flattens openalex_data for component compatibility)
  // For papers missing openalex_data (legacy data), fetch fresh data from OpenAlex
  // Include added_at from project_works for each paper
  const transformedPapers =
    ((projectWorks as ProjectWork[] | null)
      ?.map((pw) => {
        if (!pw.works) return null;
        const paper = transformWorkToDBPaper(pw.works) as ProjectPaper;
        paper.added_at = pw.added_at;
        return paper;
      })
      .filter(Boolean) as ProjectPaper[]) || [];

  // Check for papers with missing authorships and refetch them
  const supabaseAdmin = getAdminClient();
  const papers: ProjectPaper[] = await Promise.all(
    transformedPapers.map(async (paper) => {
      const missingAbstract =
        !paper.abstract || paper.abstract.trim().length === 0;

      // Only refetch from OpenAlex if the abstract is missing
      if (missingAbstract) {
        try {
          const freshPaper = await fetchById(paper.id);
          if (freshPaper && freshPaper.abstract) {
            // Write the abstract back to DB so this is a one-time fix
            const shortId = paper.id.replace(/^https:\/\/openalex\.org\//, "");
            supabaseAdmin
              .from("works")
              .update({ abstract: freshPaper.abstract })
              .eq("id", shortId)
              .then(({ error }) => {
                if (error)
                  console.error(
                    `Failed to backfill abstract for ${shortId}:`,
                    error.message,
                  );
              });
            return { ...freshPaper, added_at: paper.added_at } as ProjectPaper;
          }
        } catch (error) {
          console.error(`Failed to refetch paper ${paper.id}:`, error);
        }
      }
      return paper;
    }),
  );

  return (
    <div className="project-detail-page flex flex-col h-[calc(100vh-var(--header-offset,3.5rem))] mx-auto px-4 py-4 max-w-full w-full overflow-hidden">
      {/* Papers Content with View Toggle - flex-1 to take remaining height */}
      <ProjectDetailContent
        projectId={params.id}
        papers={papers}
        projectName={project.name}
        isDefault={project.is_default}
        isPublic={project.is_public || false}
        slug={project.slug || null}
        initialSortPreference={project.sort_preference || "newest"}
      />
    </div>
  );
}
