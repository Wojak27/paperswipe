import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import BookmarkedPapersList from '@/components/BookmarkedPapersList';
import HotPapersDetailView from '@/components/HotPapersDetailView';

async function getSavedPapers() {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  // Calculate 24 hours ago for Hot papers expiry
  const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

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

  // Filter hot papers to last 24 hours only
  const hot = interactions
    .filter((i) => i.action === 'hot' && i.created_at >= twentyFourHoursAgo)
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
    <div className="container mx-auto px-4 py-8">
      <h1 className="text-3xl font-bold mb-8">Your saved papers</h1>

      {/* Hot papers */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4 flex items-center gap-2">
          <span className="text-red-500">❤️</span> Today's Hot
          {hot.length > 0 && (
            <span className="text-sm font-normal text-muted-foreground">
              ({hot.length} {hot.length === 1 ? 'paper' : 'papers'})
            </span>
          )}
        </h2>
        <p className="text-sm text-muted-foreground mb-4">Papers you marked as hot in the last 24 hours</p>

        <HotPapersDetailView papers={hot} />
      </section>

      {/* Bookmarked papers */}
      <section>
        <h2 className="text-2xl font-semibold mb-4 flex items-center gap-2">
          <span className="text-blue-500">🔖</span> Bookmarked
        </h2>

        <BookmarkedPapersList papers={bookmarked} />
      </section>
    </div>
  );
}
