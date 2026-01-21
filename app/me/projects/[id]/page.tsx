import { redirect, notFound } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { ArrowLeft } from 'lucide-react';
import ProjectDetailContent from '@/components/ProjectDetailContent';
import PublishButton from '@/components/PublishButton';
import { DBPaper } from '@/lib/papers';

interface ProjectPaper {
  paper_id: string;
  added_at: string;
  papers: DBPaper;
}

export default async function ProjectDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect('/');
  }

  // Fetch project details including is_public and slug for reading list feature
  const { data: project, error: projectError } = await supabase
    .from('projects')
    .select('id, name, is_default, is_public, slug, created_at')
    .eq('id', params.id)
    .eq('user_id', user.id)
    .single();

  if (projectError || !project) {
    notFound();
  }

  // Fetch papers in this project with full paper details
  // Use * to get all columns including openalex_data for complete paper info
  const { data: projectPapers } = await supabase
    .from('project_papers')
    .select(`
      paper_id,
      added_at,
      papers (*)
    `)
    .eq('project_id', params.id)
    .order('added_at', { ascending: false });

  const papers = (projectPapers as ProjectPaper[] | null)?.map(pp => pp.papers).filter(Boolean) || [];

  return (
    <div className="mx-auto px-4 py-6 max-w-full w-full">
      {/* Compact Header */}
      <div className="mb-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link
              href="/me/projects"
              className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="w-4 h-4 mr-1" />
              Back
            </Link>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold">
                {project.name}
              </h1>
              {project.is_default && (
                <span className="text-xs text-muted-foreground">
                  (Default)
                </span>
              )}
            </div>
          </div>
          {/* Publish button for reading list feature */}
          <PublishButton
            projectId={project.id}
            projectName={project.name}
            isPublic={project.is_public || false}
            slug={project.slug || null}
          />
        </div>
      </div>

      {/* Papers Content with View Toggle */}
      <ProjectDetailContent projectId={params.id} papers={papers} />
    </div>
  );
}
