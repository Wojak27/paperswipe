import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { timeAgo } from '@/lib/time';
import { ExternalLink } from 'lucide-react';

async function getSavedPapers() {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  // Get user's interactions
  const { data: interactions } = await supabase
    .from('interactions')
    .select('paper_id, action, created_at')
    .eq('user_id', user.id)
    .in('action', ['hot', 'bookmark'])
    .order('created_at', { ascending: false });

  if (!interactions || interactions.length === 0) {
    return { hot: [], bookmarked: [] };
  }

  const paperIds = interactions.map((i) => i.paper_id);

  // Get paper details
  const { data: papers } = await supabase
    .from('papers')
    .select('*')
    .in('id', paperIds);

  const papersMap = new Map(papers?.map((p) => [p.id, p]) || []);

  const hot = interactions
    .filter((i) => i.action === 'hot')
    .map((i) => ({ ...papersMap.get(i.paper_id), saved_at: i.created_at }))
    .filter((p) => p.id);

  const bookmarked = interactions
    .filter((i) => i.action === 'bookmark')
    .map((i) => ({ ...papersMap.get(i.paper_id), saved_at: i.created_at }))
    .filter((p) => p.id);

  return { hot, bookmarked };
}

export default async function SavedPage() {
  const saved = await getSavedPapers();

  if (!saved) {
    redirect('/try');
  }

  const { hot, bookmarked } = saved;

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      <h1 className="text-3xl font-bold mb-8">Your saved papers</h1>

      {/* Hot papers */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4 flex items-center gap-2">
          <span className="text-red-500">❤️</span> Hot ({hot.length})
        </h2>

        {hot.length === 0 ? (
          <p className="text-muted-foreground">No hot papers yet</p>
        ) : (
          <div className="space-y-4">
            {hot.map((paper: any) => (
              <div
                key={paper.id}
                className="border border-border rounded-lg p-4 space-y-2"
              >
                <h3 className="font-semibold text-lg line-clamp-2">
                  {paper.title}
                </h3>
                <p className="text-sm text-muted-foreground">
                  {paper.authors.slice(0, 3).join(', ')}
                  {paper.authors.length > 3 && ` +${paper.authors.length - 3}`}
                </p>
                <div className="flex flex-wrap gap-2">
                  {paper.categories.slice(0, 4).map((cat: string) => (
                    <span
                      key={cat}
                      className="px-2 py-1 bg-secondary text-secondary-foreground text-xs rounded-full"
                    >
                      {cat}
                    </span>
                  ))}
                </div>
                <div className="flex items-center gap-3 pt-2">
                  <Button asChild size="sm" variant="default">
                    <a href={paper.pdf_url} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="w-3 h-3 mr-1" />
                      PDF
                    </a>
                  </Button>
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/paper/${paper.id}`}>Details</Link>
                  </Button>
                  <span className="text-xs text-muted-foreground ml-auto">
                    Saved {timeAgo(paper.saved_at)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Bookmarked papers */}
      <section>
        <h2 className="text-2xl font-semibold mb-4 flex items-center gap-2">
          <span className="text-blue-500">🔖</span> Bookmarked ({bookmarked.length})
        </h2>

        {bookmarked.length === 0 ? (
          <p className="text-muted-foreground">No bookmarked papers yet</p>
        ) : (
          <div className="space-y-4">
            {bookmarked.map((paper: any) => (
              <div
                key={paper.id}
                className="border border-border rounded-lg p-4 space-y-2"
              >
                <h3 className="font-semibold text-lg line-clamp-2">
                  {paper.title}
                </h3>
                <p className="text-sm text-muted-foreground">
                  {paper.authors.slice(0, 3).join(', ')}
                  {paper.authors.length > 3 && ` +${paper.authors.length - 3}`}
                </p>
                <div className="flex flex-wrap gap-2">
                  {paper.categories.slice(0, 4).map((cat: string) => (
                    <span
                      key={cat}
                      className="px-2 py-1 bg-secondary text-secondary-foreground text-xs rounded-full"
                    >
                      {cat}
                    </span>
                  ))}
                </div>
                <div className="flex items-center gap-3 pt-2">
                  <Button asChild size="sm" variant="default">
                    <a href={paper.pdf_url} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="w-3 h-3 mr-1" />
                      PDF
                    </a>
                  </Button>
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/paper/${paper.id}`}>Details</Link>
                  </Button>
                  <span className="text-xs text-muted-foreground ml-auto">
                    Saved {timeAgo(paper.saved_at)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
