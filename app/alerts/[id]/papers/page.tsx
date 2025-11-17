import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import Link from 'next/link';
import { ArrowLeft, ExternalLink } from 'lucide-react';

export default async function AlertPapersPage({ params }: { params: { id: string } }) {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect('/');
  }

  // Fetch the alert
  const { data: alert } = await supabase
    .from('scholar_alerts')
    .select('*')
    .eq('id', params.id)
    .eq('user_id', user.id)
    .single();

  if (!alert) {
    redirect('/me/settings');
  }

  // Fetch papers from this alert
  const { data: alertPapers } = await supabase
    .from('alert_papers')
    .select(`
      paper_id,
      discovered_at,
      relevance_score,
      papers (
        id,
        title,
        abstract,
        authors,
        published_at,
        pdf_url
      )
    `)
    .eq('alert_id', params.id)
    .order('discovered_at', { ascending: false })
    .limit(50);

  const papers = (alertPapers || []).map((ap: any) => ap.papers).filter(Boolean);

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      <Link
        href="/me/settings"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-6"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Settings
      </Link>

      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2">{alert.name}</h1>
        <p className="text-muted-foreground">
          {papers.length} papers discovered from this alert
        </p>
      </div>

      {papers.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">
          <p>No papers found yet.</p>
          <p className="text-sm mt-2">Papers will appear here as the alert discovers them.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {papers.map((paper: any) => (
            <div
              key={paper.id}
              className="p-6 bg-card border border-border rounded-lg hover:border-primary/50 transition-colors"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <h3 className="font-semibold text-lg mb-2">{paper.title}</h3>

                  {paper.authors && paper.authors.length > 0 && (
                    <p className="text-sm text-muted-foreground mb-3">
                      {paper.authors.slice(0, 5).join(', ')}
                      {paper.authors.length > 5 && ' et al.'}
                    </p>
                  )}

                  {paper.abstract && (
                    <p className="text-sm text-muted-foreground line-clamp-3 mb-3">
                      {paper.abstract}
                    </p>
                  )}

                  <div className="flex items-center gap-4 text-xs text-muted-foreground">
                    <span className="font-mono">{paper.id}</span>
                    {paper.published_at && (
                      <span>{new Date(paper.published_at).toLocaleDateString()}</span>
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  {paper.pdf_url && (
                    <a
                      href={paper.pdf_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90 transition-colors text-sm whitespace-nowrap flex items-center gap-2"
                    >
                      <ExternalLink className="w-4 h-4" />
                      View PDF
                    </a>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
