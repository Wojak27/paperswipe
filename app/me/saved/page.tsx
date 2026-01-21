'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import SavedPapersView from '@/components/SavedPapersView';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { createClient } from '@/lib/supabase/client';
import { UserTag } from '@/lib/types/tags';
import { UserSavedDBPaper } from '@/components/HotPapersList';
import { transformWorkToDBPaper } from '@/lib/papers';

export default function SavedPage() {
  const router = useRouter();
  const [hot, setHot] = useState<UserSavedDBPaper[]>([]);
  const [bookmarked, setBookmarked] = useState<UserSavedDBPaper[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchPapers() {
      try {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();

        if (!user) {
          router.push('/try');
          return;
        }

        // Calculate 24 hours ago for Hot papers expiry
        const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

        // Get user's interactions from work_interactions table
        const { data: interactions } = await supabase
          .from('work_interactions')
          .select('work_id, action, created_at')
          .eq('user_id', user.id)
          .in('action', ['hot', 'bookmark'])
          .order('created_at', { ascending: false });

        if (!interactions || interactions.length === 0) {
          setHot([]);
          setBookmarked([]);
          setLoading(false);
          return;
        }

        const workIds = interactions.map((i) => i.work_id);

        // Get work details from works table
        const { data: works } = await supabase
          .from('works')
          .select('*')
          .in('id', workIds);

        // Transform works to DBPaper format (flattens openalex_data)
        const worksMap = new Map(
          works?.map((w) => [w.id, transformWorkToDBPaper(w)]) || []
        );

        // Helper to refetch paper if authorships are missing
        const enrichPaperIfNeeded = async (paper: any, savedAt: string) => {
          if (!paper) return null;

          // If authorships is empty, refetch from API
          if (!paper.authorships || paper.authorships.length === 0) {
            try {
              const response = await fetch(`/api/paper/${paper.id}`);
              if (response.ok) {
                const freshPaper = await response.json();
                if (freshPaper.authorships?.length > 0) {
                  return { ...freshPaper, saved_at: savedAt };
                }
              }
            } catch (error) {
              console.error(`Failed to refetch paper ${paper.id}:`, error);
            }
          }
          return { ...paper, saved_at: savedAt };
        };

        // Filter hot papers to last 24 hours only and sort by expiry time (least time remaining first)
        const hotInteractions = interactions
          .filter((i) => i.action === 'hot' && i.created_at >= twentyFourHoursAgo);

        const hotPapersPromises = hotInteractions.map((i) =>
          enrichPaperIfNeeded(worksMap.get(i.work_id), i.created_at)
        );
        const hotPapers = (await Promise.all(hotPapersPromises))
          .filter((p) => p?.id)
          .sort((a, b) => {
            // Sort by saved_at ascending (oldest first = least time remaining)
            return new Date(a.saved_at).getTime() - new Date(b.saved_at).getTime();
          });

        const bookmarkInteractions = interactions.filter((i) => i.action === 'bookmark');
        const bookmarkedPapersPromises = bookmarkInteractions.map((i) =>
          enrichPaperIfNeeded(worksMap.get(i.work_id), i.created_at)
        );
        const bookmarkedPapers = (await Promise.all(bookmarkedPapersPromises))
          .filter((p) => p?.id);

        // Fetch tags for all papers (still uses paper_tags table with work IDs)
        if (workIds.length > 0) {
          const { data: paperTags } = await supabase
            .from('paper_tags')
            .select(`
              paper_id,
              user_tags (
                id,
                user_id,
                name,
                color,
                tag_type,
                default_tag_id,
                created_at,
                updated_at
              )
            `)
            .eq('user_id', user.id)
            .in('paper_id', workIds);

          // Create a map of work_id to tags
          const tagsMap = new Map<string, UserTag[]>();
          if (paperTags) {
            paperTags.forEach((pt: any) => {
              if (pt.user_tags) {
                if (!tagsMap.has(pt.paper_id)) {
                  tagsMap.set(pt.paper_id, []);
                }
                tagsMap.get(pt.paper_id)!.push(pt.user_tags);
              }
            });
          }

          // Add tags to papers
          hotPapers.forEach((p: UserSavedDBPaper) => {
            p.tags = tagsMap.get(p.id) || [];
          });
          bookmarkedPapers.forEach((p: UserSavedDBPaper) => {
            p.tags = tagsMap.get(p.id) || [];
          });
        }

        setHot(hotPapers as UserSavedDBPaper[]);
        setBookmarked(bookmarkedPapers as UserSavedDBPaper[]);
      } catch (error) {
        console.error('Error fetching papers:', error);
      } finally {
        setLoading(false);
      }
    }

    fetchPapers();
  }, [router]);

  if (loading) {
    return (
      <div className="container mx-auto px-4 pb-8 flex items-center justify-center min-h-[400px]">
        <p className="text-muted-foreground">Loading...</p>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 pb-8">
      <Tabs defaultValue="hot" className="w-full">
        <TabsList className="sticky top-14 z-30 bg-background border-b w-full justify-start rounded-none h-auto p-0">
          <TabsTrigger
            value="hot"
            className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent px-6 py-3"
          >
            Today's Hot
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
            Bookmarks
            {bookmarked.length > 0 && (
              <span className="ml-2 text-xs text-muted-foreground">
                ({bookmarked.length})
              </span>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="hot" className="mt-0">
          <SavedPapersView papers={hot} type="hot" />
        </TabsContent>

        <TabsContent value="bookmarks" className="mt-0">
          <SavedPapersView papers={bookmarked} type="bookmark" />
        </TabsContent>
      </Tabs>
    </div>
  );
}
