'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import SavedPapersView from '@/components/saved-papers/SavedPapersView';
import { Tabs, TabsContent, TabsTrigger } from '@/components/ui/tabs';
import { createClient } from '@/lib/supabase/client';
import { UserSavedDBPaper } from '@/components/saved-papers/HotPapersList';
import { transformWorkToDBPaper } from '@/lib/papers';
import { usePdfVisibility } from '@/hooks/usePdfVisibility';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import PullToRefresh from '@/components/navigation-layout/PullToRefresh';
import { useConsoleCache } from '@/lib/consoleCacheStore';

export default function SavedPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showPdf, togglePdf } = usePdfVisibility();

  // Read cache for instant restoration (null until Zustand hydrates from sessionStorage)
  const cached = useConsoleCache((s) => s.savedPapers);
  const setSavedPapers = useConsoleCache((s) => s.setSavedPapers);

  const [hot, setHot] = useState<UserSavedDBPaper[]>([]);
  const [bookmarked, setBookmarked] = useState<UserSavedDBPaper[]>([]);
  const [isFirstLoad, setIsFirstLoad] = useState(true);

  // Restore from cache after Zustand persist hydrates from sessionStorage
  const cacheRestoredRef = useRef(false);
  useEffect(() => {
    if (cached && !cacheRestoredRef.current) {
      cacheRestoredRef.current = true;
      setHot(cached.hot);
      setBookmarked(cached.bookmarked);
      setIsFirstLoad(false);
    }
  }, [cached]);

  const [activeTab, setActiveTab] = useState(() => {
    const tabParam = searchParams.get("tab");
    return tabParam === "bookmarks" ? "bookmarks" : "hot";
  });

  // Update browser tab title based on active tab
  useEffect(() => {
    document.title = activeTab === 'bookmarks' ? 'Bookmarks | PaperSwipe' : 'Review | PaperSwipe';
  }, [activeTab]);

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

  // Track if component is still mounted to avoid state updates after unmount
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const fetchPapers = useCallback(async () => {
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();

      if (!user) {
        router.push('/');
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
        if (!mountedRef.current) return;
        setHot([]);
        setBookmarked([]);
        setSavedPapers([], []);
        setIsFirstLoad(false);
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

      // Filter hot papers to last 24 hours only and sort by expiry time (least time remaining first)
      const hotInteractions = interactions
        .filter((i) => i.action === 'hot' && i.created_at >= twentyFourHoursAgo);

      const hotPapers = hotInteractions
        .map((i) => {
          const paper = worksMap.get(i.work_id);
          return paper ? { ...paper, saved_at: i.created_at } : null;
        })
        .filter((p) => p?.id)
        .sort((a, b) => {
          // Sort by saved_at ascending (oldest first = least time remaining)
          return new Date(a!.saved_at).getTime() - new Date(b!.saved_at).getTime();
        });

      const bookmarkInteractions = interactions.filter((i) => i.action === 'bookmark');
      const bookmarkedPapers = bookmarkInteractions
        .map((i) => {
          const paper = worksMap.get(i.work_id);
          return paper ? { ...paper, saved_at: i.created_at } : null;
        })
        .filter((p) => p?.id);

      if (!mountedRef.current) return;
      setHot(hotPapers as UserSavedDBPaper[]);
      setBookmarked(bookmarkedPapers as UserSavedDBPaper[]);
      setSavedPapers(hotPapers as UserSavedDBPaper[], bookmarkedPapers as UserSavedDBPaper[]);
    } catch (error) {
      console.error('Error fetching papers:', error);
    } finally {
      if (mountedRef.current) setIsFirstLoad(false);
    }
  }, [router, setSavedPapers]);

  // Fetch on mount (silently updates behind cached data)
  useEffect(() => {
    fetchPapers();
  }, [fetchPapers]);

  if (isFirstLoad) {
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
        <div className="sticky top-14 z-30 border-b border-gray-300 dark:border-gray-600 bg-gray-100 dark:bg-gray-800">
          <div className="container mx-auto px-2">
            <div className="flex items-end justify-between pt-1.5">
              <div className="flex items-end gap-0">
                <TabsTrigger
                  value="hot"
                  className={`
                    relative flex items-center gap-2 px-3 py-2 text-sm font-medium whitespace-nowrap
                    transition-all duration-150 border rounded-none
                    ${activeTab === 'hot'
                      ? 'bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-600 border-b-white dark:border-b-gray-900 -mb-px z-10 text-gray-900 dark:text-gray-100'
                      : 'bg-gray-50 dark:bg-gray-800/60 border-gray-200 dark:border-gray-700 border-b-gray-300 dark:border-b-gray-600 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700/60 hover:text-gray-700 dark:hover:text-gray-300'
                    }
                  `}
                >
                  Review
                  {hot.length > 0 && (
                    <span className="text-xs opacity-60 font-normal">
                      ({hot.length})
                    </span>
                  )}
                </TabsTrigger>
                <TabsTrigger
                  value="bookmarks"
                  className={`
                    relative flex items-center gap-2 px-3 py-2 text-sm font-medium whitespace-nowrap
                    transition-all duration-150 border rounded-none
                    ${activeTab === 'bookmarks'
                      ? 'bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-600 border-b-white dark:border-b-gray-900 -mb-px z-10 text-gray-900 dark:text-gray-100'
                      : 'bg-gray-50 dark:bg-gray-800/60 border-gray-200 dark:border-gray-700 border-b-gray-300 dark:border-b-gray-600 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700/60 hover:text-gray-700 dark:hover:text-gray-300'
                    }
                  `}
                >
                  Bookmarks
                  {bookmarked.length > 0 && (
                    <span className="text-xs opacity-60 font-normal">
                      ({bookmarked.length})
                    </span>
                  )}
                </TabsTrigger>
              </div>

              {/* PDF visibility toggle */}
              <div className="pr-2 pb-1.5 flex items-center">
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
            </div>
          </div>
        </div>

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
