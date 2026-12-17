import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { UserSavedDBPaper } from '@/components/saved-papers/HotPapersList';
import type { Tag } from '@/hooks/useTags';

// ── Types ───────────────────────────────────────────────────────────────────

interface SavedPapersCache {
  hot: UserSavedDBPaper[];
  bookmarked: UserSavedDBPaper[];
  timestamp: number;
}

export interface ProjectSummary {
  id: string;
  name: string;
  is_default: boolean;
  created_at: string;
  paperCount: number;
}

interface ProjectsListCache {
  projects: ProjectSummary[];
  tier: 'free' | 'pro' | 'lifetime';
  timestamp: number;
}

export interface ReadingProgress {
  maxPageReached: number;
  totalPages: number;
  currentPage: number;
}

interface ProjectDetailCache {
  papers: UserSavedDBPaper[];
  readingProgress?: Record<string, ReadingProgress>;
  tags?: Tag[];
  workTagMap?: Record<string, Tag[]>;
  userTier?: string;
  timestamp: number;
}

interface ConsoleCacheState {
  _hasHydrated: boolean;

  savedPapers: SavedPapersCache | null;
  projectsList: ProjectsListCache | null;
  projectDetails: Record<string, ProjectDetailCache>;

  setHasHydrated: (v: boolean) => void;

  // Saved papers
  setSavedPapers: (hot: UserSavedDBPaper[], bookmarked: UserSavedDBPaper[]) => void;
  removeSavedPaper: (id: string, type: 'hot' | 'bookmarked') => void;

  // Projects list
  setProjectsList: (projects: ProjectSummary[], tier: 'free' | 'pro' | 'lifetime') => void;

  // Project detail
  setProjectDetail: (projectId: string, papers: UserSavedDBPaper[]) => void;
  updateProjectDetailExtra: (projectId: string, extra: Partial<Pick<ProjectDetailCache, 'readingProgress' | 'tags' | 'workTagMap' | 'userTier'>>) => void;
  clearProjectDetail: (projectId: string) => void;
}

// ── Constants ───────────────────────────────────────────────────────────────

const MAX_AGE_MS = 30 * 60 * 1000; // 30 minutes

export function isStale(timestamp: number | undefined): boolean {
  if (!timestamp) return true;
  return Date.now() - timestamp > MAX_AGE_MS;
}

// ── Store ───────────────────────────────────────────────────────────────────

export const useConsoleCache = create<ConsoleCacheState>()(
  persist(
    (set) => ({
      _hasHydrated: false,
      savedPapers: null,
      projectsList: null,
      projectDetails: {},

      setHasHydrated: (v) => set({ _hasHydrated: v }),

      setSavedPapers: (hot, bookmarked) =>
        set({ savedPapers: { hot, bookmarked, timestamp: Date.now() } }),

      removeSavedPaper: (id, type) =>
        set((s) => {
          if (!s.savedPapers) return s;
          return {
            savedPapers: {
              ...s.savedPapers,
              [type]: s.savedPapers[type].filter((p) => p.id !== id),
              timestamp: s.savedPapers.timestamp, // keep original timestamp
            },
          };
        }),

      setProjectsList: (projects, tier) =>
        set({ projectsList: { projects, tier, timestamp: Date.now() } }),

      setProjectDetail: (projectId, papers) =>
        set((s) => ({
          projectDetails: {
            ...s.projectDetails,
            [projectId]: { ...s.projectDetails[projectId], papers, timestamp: Date.now() },
          },
        })),

      updateProjectDetailExtra: (projectId, extra) =>
        set((s) => {
          const existing = s.projectDetails[projectId];
          if (!existing) return s;
          return {
            projectDetails: {
              ...s.projectDetails,
              [projectId]: { ...existing, ...extra },
            },
          };
        }),

      clearProjectDetail: (projectId) =>
        set((s) => {
          const { [projectId]: _, ...rest } = s.projectDetails;
          return { projectDetails: rest };
        }),
    }),
    {
      name: 'paperswipe-console-cache',
      storage: createJSONStorage(() =>
        typeof window !== 'undefined' ? sessionStorage : ({
          getItem: () => null,
          setItem: () => {},
          removeItem: () => {},
        } as unknown as Storage)
      ),
      partialize: (state) => ({
        savedPapers: state.savedPapers,
        projectsList: state.projectsList,
        projectDetails: state.projectDetails,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    },
  ),
);
