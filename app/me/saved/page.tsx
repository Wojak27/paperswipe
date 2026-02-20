'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import SavedPapersView from '@/components/saved-papers/SavedPapersView';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { createClient } from '@/lib/supabase/client';
import { UserSavedDBPaper } from '@/components/saved-papers/HotPapersList';
import { transformWorkToDBPaper } from '@/lib/papers';
import { usePdfVisibility } from '@/hooks/usePdfVisibility';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import PullToRefresh from '@/components/navigation-layout/PullToRefresh';

export default function SavedPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [hot, setHot] = useState<UserSavedDBPaper[]>([]);
  const [bookmarked, setBookmarked] = useState<UserSavedDBPaper[]>([]);
  const [loading, setLoading] = useState(true);
  const { showPdf, togglePdf } = usePdfVisibility();
  const [activeTab, setActiveTab] = useState(() => {
    const tabParam = searchParams.get("tab");
    return tabParam === "bookmarks" ? "bookmarks" : "hot";
  });

  const handleTabChange = (value: string) => {
    setActiveTab(value);
    const params = new URLSearchParams(searchParams.toString());
    if (value === "hot") {
      params.delete("tab");
    } else {
      params.set("tab", value);
    }
    // Remove paper param when switching tabs since papers differ per tab
    params.delete("paper");
    router.replace(`?${params.toString()}`, { scroll: false });
  };

  const fetchPapers = useCallback(async () => {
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

      setHot(hotPapers as UserSavedDBPaper[]);
      setBookmarked(bookmarkedPapers as UserSavedDBPaper[]);
    } catch (error) {
      console.error('Error fetching papers:', error);
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    fetchPapers();
  }, [fetchPapers]);

  // Refetch when navigating back to this tab or when new papers are added
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        fetchPapers();
      }
    };
    const handleHotAdded = () => fetchPapers();

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('hot-interaction-success', handleHotAdded);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('hot-interaction-success', handleHotAdded);
    };
  }, [fetchPapers]);

  if (loading) {
    return (
      <div
        className="w-full h-[calc(100vh-var(--header-offset,3.5rem))] px-4 py-4 flex flex-col gap-4"
        style={{ animation: 'skeletonFadeIn 0.3s ease-out' }}
      >
        <style>{`
          @keyframes skeletonFadeIn {
            from { opacity: 0; }
            to { opacity: 1; }
          }
          @keyframes shimmer {
            0% { background-position: -200% 0; }
            100% { background-position: 200% 0; }
          }
          .shimmer {
            background: linear-gradient(90deg, hsl(var(--muted)) 25%, hsl(var(--muted-foreground) / 0.08) 50%, hsl(var(--muted)) 75%);
            background-size: 200% 100%;
            animation: shimmer 1.5s ease-in-out infinite;
          }
        `}</style>

        {/* Tab bar skeleton */}
        <div className="flex gap-4 border-b pb-3">
          <div className="h-5 w-24 rounded shimmer" />
          <div className="h-5 w-24 rounded shimmer" />
        </div>

        {/* Two-column layout skeleton */}
        <div className="flex gap-4 flex-1 min-h-0">
          <div className="w-80 space-y-3 flex-shrink-0 overflow-hidden">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="border rounded-lg p-3 space-y-2">
                <div className="h-4 w-full rounded shimmer" />
                <div className="h-4 w-3/4 rounded shimmer" />
                <div className="h-3 w-1/2 rounded shimmer" />
                <div className="flex gap-2">
                  <div className="h-5 w-16 rounded-full shimmer" />
                  <div className="h-5 w-12 rounded-full shimmer" />
                </div>
              </div>
            ))}
          </div>

          <div className="flex-1 hidden md:block">
            <div className="h-full rounded-lg shimmer" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full flex flex-col flex-1 min-h-0">
      <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full flex flex-col flex-1 min-h-0">
        <TabsList className="sticky top-14 z-30 bg-background border-b w-full justify-between rounded-none h-auto p-0 px-4">
          <div className="flex">
            <TabsTrigger
              value="hot"
              className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent px-6 py-3"
            >
              Review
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
          </div>

          {/* PDF visibility toggle */}
          <div className="pr-4 flex items-center">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <label
                    className="flex items-center gap-2 cursor-pointer select-none"
                    onClick={(e) => {
                      e.preventDefault();
                      togglePdf();
                    }}
                  >
                    <span className="text-xs text-muted-foreground">
                      Always show PDF
                    </span>
                    <div className="relative inline-block w-11 h-6">
                      <div
                        className={`w-full h-full rounded-full transition-colors ${
                          showPdf ? 'bg-primary' : 'bg-slate-200 dark:bg-slate-700'
                        }`}
                      ></div>
                      <div
                        className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white dark:bg-slate-100 rounded-full shadow-sm transition-transform ${
                          showPdf ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      ></div>
                    </div>
                  </label>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="max-w-[250px]">
                  <p>When enabled, PDFs will automatically load when available. Open source links are used which might not always work.</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>
        </TabsList>

        <TabsContent value="hot" className="mt-0 flex-1 min-h-0 flex flex-col">
          <PullToRefresh onRefresh={fetchPapers} className="flex-1 min-h-0 flex flex-col">
            <SavedPapersView papers={hot} type="hot" showPdf={showPdf} />
          </PullToRefresh>
        </TabsContent>

        <TabsContent value="bookmarks" className="mt-0 flex-1 min-h-0 flex flex-col">
          <PullToRefresh onRefresh={fetchPapers} className="flex-1 min-h-0 flex flex-col">
            <SavedPapersView papers={bookmarked} type="bookmark" showPdf={showPdf} />
          </PullToRefresh>
        </TabsContent>
      </Tabs>
    </div>
  );
}
