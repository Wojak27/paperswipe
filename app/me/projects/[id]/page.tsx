import { redirect, notFound } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { ArrowLeft } from 'lucide-react';
import ProjectDetailContent from '@/components/ProjectDetailContent';
import PublishButton from '@/components/PublishButton';
import { DBPaper, transformWorkToDBPaper, fetchById } from '@/lib/papers';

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

  // Fetch papers in this project with full work details
  // Use * to get all columns including openalex_data for complete paper info
  const { data: projectWorks } = await supabase
    .from('project_works')
    .select(`
      work_id,
      added_at,
      works (*)
    `)
    .eq('project_id', params.id)
    .order('added_at', { ascending: false });

  // Transform works to DBPaper format (flattens openalex_data for component compatibility)
  // For papers missing openalex_data (legacy data), fetch fresh data from OpenAlex
  // Include added_at from project_works for each paper
  const transformedPapers = (projectWorks as ProjectWork[] | null)
    ?.map(pw => {
      if (!pw.works) return null;
      const paper = transformWorkToDBPaper(pw.works) as ProjectPaper;
      paper.added_at = pw.added_at;
      return paper;
    })
    .filter(Boolean) as ProjectPaper[] || [];

  // Check for papers with missing authorships and refetch them
  const papers: ProjectPaper[] = await Promise.all(
    transformedPapers.map(async (paper) => {
      // If authorships is empty, the paper might be missing openalex_data - refetch it
      if (!paper.authorships || paper.authorships.length === 0) {
        try {
          const freshPaper = await fetchById(paper.id);
          if (freshPaper && freshPaper.authorships?.length > 0) {
            return { ...freshPaper, added_at: paper.added_at } as ProjectPaper;
          }
        } catch (error) {
          console.error(`Failed to refetch paper ${paper.id}:`, error);
        }
      }
      return paper;
    })
  );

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
