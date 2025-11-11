import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import BookmarkedPapersList from '@/components/BookmarkedPapersList';
import HotPapersDetailView from '@/components/HotPapersDetailView';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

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
    <div className="container mx-auto px-4 pb-8">
      <Tabs defaultValue="hot" className="w-full">
        <TabsList className="sticky top-14 z-30 bg-background border-b w-full justify-start rounded-none h-auto p-0">
          <TabsTrigger
            value="hot"
            className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent px-6 py-3"
          >
            <span className="text-red-500 mr-2">❤️</span> Today's Hot
            {hot.length > 0 && (
              <span className="ml-2 text-xs text-muted-foreground">
                ({hot.length})
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger
            value="bookmarks"
            className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent px-6 py-3"
          >
            <span className="text-blue-500 mr-2">🔖</span> Bookmarks
            {bookmarked.length > 0 && (
              <span className="ml-2 text-xs text-muted-foreground">
                ({bookmarked.length})
              </span>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="hot" className="mt-0">
          <HotPapersDetailView papers={hot} />
        </TabsContent>

        <TabsContent value="bookmarks" className="mt-6">
          <BookmarkedPapersList papers={bookmarked} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
