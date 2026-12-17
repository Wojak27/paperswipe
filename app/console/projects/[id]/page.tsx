import { redirect, notFound } from "next/navigation";
import { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import ProjectDetailContent from "@/components/project-management/ProjectDetailContent";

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
    title: project?.name ? `Collection: ${project.name}` : "Collection",
  };
}

export default async function ProjectDetailPage({
  params,
  searchParams,
}: {
  searchParams: { view?: string };
  params: { id: string };
}) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/");
  }

  // Only fetch lightweight project metadata — papers are fetched client-side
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

  return (
    <div className="project-detail-page flex flex-col h-[calc(100vh-var(--header-offset,3.5rem))] mx-auto px-4 py-4 max-w-full w-full overflow-hidden">
      <ProjectDetailContent
        projectId={params.id}
        initialTimeline={searchParams.view === "timeline"}
        projectName={project.name}
        isDefault={project.is_default}
        isPublic={project.is_public || false}
        slug={project.slug || null}
        initialSortPreference={project.sort_preference || "newest"}
      />
    </div>
  );
}
