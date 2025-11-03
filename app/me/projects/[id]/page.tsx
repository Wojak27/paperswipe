import { redirect, notFound } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { ArrowLeft, ExternalLink } from 'lucide-react';

interface Paper {
  id: string;
  title: string;
  abstract: string;
  authors: string[];
  categories: string[];
  published_at: string;
  abs_url: string;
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
        abs_url
      )
    `)
    .eq('project_id', params.id)
    .order('added_at', { ascending: false });

  const papers = (projectPapers as ProjectPaper[] | null)?.map(pp => pp.papers) || [];

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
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

      {/* Papers List */}
      {papers.length === 0 ? (
        <div className="text-center py-12 bg-muted/50 rounded-lg">
          <p className="text-muted-foreground mb-4">
            No papers in this project yet
          </p>
          <p className="text-sm text-muted-foreground">
            Bookmark papers while swiping to add them to this project
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {papers.map((paper) => (
            <div
              key={paper.id}
              className="p-6 bg-card border border-border rounded-lg hover:border-primary transition-colors"
            >
              {/* Title */}
              <div className="flex items-start justify-between gap-4 mb-3">
                <h2 className="text-lg font-semibold flex-1">
                  {paper.title}
                </h2>
                <a
                  href={paper.abs_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary hover:text-primary/80 flex-shrink-0"
                  title="View on arXiv"
                >
                  <ExternalLink className="w-5 h-5" />
                </a>
              </div>

              {/* Authors */}
              <p className="text-sm text-muted-foreground mb-3">
                {paper.authors.slice(0, 3).join(', ')}
                {paper.authors.length > 3 && ` +${paper.authors.length - 3} more`}
              </p>

              {/* Abstract (truncated) */}
              <p className="text-sm text-foreground/80 line-clamp-3 mb-3">
                {paper.abstract}
              </p>

              {/* Categories */}
              <div className="flex flex-wrap gap-2">
                {paper.categories.slice(0, 4).map((cat) => (
                  <span
                    key={cat}
                    className="px-2 py-1 bg-secondary text-secondary-foreground text-xs rounded-full"
                  >
                    {cat}
                  </span>
                ))}
                {paper.categories.length > 4 && (
                  <span className="px-2 py-1 text-xs text-muted-foreground">
                    +{paper.categories.length - 4} more
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
