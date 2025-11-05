import { redirect, notFound } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { ArrowLeft } from 'lucide-react';
import ProjectDetailContent from '@/components/ProjectDetailContent';

interface Paper {
  id: string;
  title: string;
  abstract: string;
  authors: string[];
  categories: string[];
  published_at: string;
  abs_url: string;
  pdf_url: string;
}

interface ProjectPaper {
  paper_id: string;
  added_at: string;
  papers: Paper;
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

  // Fetch project details
  const { data: project, error: projectError } = await supabase
    .from('projects')
    .select('id, name, is_default, created_at')
    .eq('id', params.id)
    .eq('user_id', user.id)
    .single();

  if (projectError || !project) {
    notFound();
  }

  // Fetch papers in this project with full paper details
  const { data: projectPapers } = await supabase
    .from('project_papers')
    .select(`
      paper_id,
      added_at,
      papers (
        id,
        title,
        abstract,
        authors,
        categories,
        published_at,
        abs_url,
        pdf_url
      )
    `)
    .eq('project_id', params.id)
    .order('added_at', { ascending: false });

  const papers = (projectPapers as ProjectPaper[] | null)?.map(pp => pp.papers) || [];

  return (
    <div className="mx-auto px-4 py-8 max-w-full w-full">
      {/* Header */}
      <div className="mb-8">
        <Link
          href="/me/projects"
          className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground mb-4"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Projects
        </Link>

        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">
              {project.name}
              {project.is_default && (
                <span className="ml-3 text-sm font-normal text-muted-foreground">
                  (Default)
                </span>
              )}
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              {papers.length} {papers.length === 1 ? 'paper' : 'papers'}
            </p>
          </div>
        </div>
      </div>

      {/* Papers Content with View Toggle */}
      <ProjectDetailContent projectId={params.id} papers={papers} />
    </div>
  );
}
