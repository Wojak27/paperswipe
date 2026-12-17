import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DBPaper } from './papers';

interface DeckCacheEntry {
  papers: DBPaper[];
  currentIndex: number;
  usedQueries: Set<string>;
  seenPaperIds: Set<string>;
  timestamp: number;
}

interface DeckCacheStore {
  // Cache keyed by deck ID
  caches: Map<string, DeckCacheEntry>;

  // Hydration state
  _hasHydrated: boolean;

  // Get cache for a specific deck
  getCache: (deckId: string) => DeckCacheEntry | undefined;

  // Save cache for a specific deck
  saveCache: (deckId: string, entry: Omit<DeckCacheEntry, 'timestamp'>) => void;

  // Clear cache for a specific deck
  clearCache: (deckId: string) => void;

  // Clear all caches
  clearAllCaches: () => void;

  // Clear old caches (older than 30 minutes)
  clearOldCaches: () => void;

  // Set hydration state
  setHasHydrated: (state: boolean) => void;
}

// Custom storage implementation for Map and Set serialization
const customStorage = {
  getItem: (name: string) => {
    if (typeof window === 'undefined') return null;

    const str = localStorage.getItem(name);
    if (!str) return null;

    try {
      const data = JSON.parse(str);

      // Deserialize Map and Sets
      if (data.state?.caches) {
        const caches = new Map();
        for (const [deckId, entry] of Object.entries(data.state.caches)) {
          caches.set(deckId, {
            ...(entry as any),
            usedQueries: new Set((entry as any).usedQueries || []),
            seenPaperIds: new Set((entry as any).seenPaperIds || []),
          });
        }
        data.state.caches = caches;
      }
      return data;
    } catch {
      localStorage.removeItem(name);
      return null;
    }
  },
  setItem: (name: string, value: any) => {
    if (typeof window === 'undefined') return;

    try {
      const data = JSON.parse(JSON.stringify({
        ...value,
        state: {
          ...value.state,
          caches: {},
        }
      }));

      // Serialize Map and Sets
      if (value.state?.caches) {
        const serializedCaches: any = {};
        for (const [deckId, entry] of value.state.caches.entries()) {
          serializedCaches[deckId] = {
            ...entry,
            usedQueries: Array.from(entry.usedQueries || []),
            seenPaperIds: Array.from(entry.seenPaperIds || []),
          };
        }
        data.state.caches = serializedCaches;
      }

      localStorage.setItem(name, JSON.stringify(data));
    } catch {
      // Silently fail — cache is best-effort
    }
  },
  removeItem: (name: string) => {
    if (typeof window === 'undefined') return;
    localStorage.removeItem(name);
  },
};

export const useDeckCache = create<DeckCacheStore>()(
  persist(
    (set, get) => ({
      caches: new Map(),
      _hasHydrated: false,

      setHasHydrated: (state: boolean) => {
        set({ _hasHydrated: state });
      },

      getCache: (deckId: string) => {
        const cache = get().caches.get(deckId);
        if (!cache) return undefined;

        // Check if cache is still valid (less than 30 minutes old)
        const cacheAge = Date.now() - cache.timestamp;
        if (cacheAge > 30 * 60 * 1000) {
          get().clearCache(deckId);
          return undefined;
        }

        return cache;
      },

      saveCache: (deckId: string, entry) => {
        set((state) => {
          const newCaches = new Map(state.caches);
          newCaches.set(deckId, { ...entry, timestamp: Date.now() });
          return { caches: newCaches };
        });
      },

      clearCache: (deckId: string) => {
        set((state) => {
          const newCaches = new Map(state.caches);
          newCaches.delete(deckId);
          return { caches: newCaches };
        });
      },

      clearAllCaches: () => {
        set({ caches: new Map() });
      },

      clearOldCaches: () => {
        set((state) => {
          const now = Date.now();
          const maxAge = 30 * 60 * 1000;
          const newCaches = new Map(state.caches);

          for (const [deckId, cache] of newCaches.entries()) {
            if (now - cache.timestamp > maxAge) {
              newCaches.delete(deckId);
            }
          }

          return { caches: newCaches };
        });
      },
    }),
    {
      name: 'deck-cache-storage',
      storage: customStorage as any,
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    }
  )
);

// Helper to serialize Sets for storage
export function serializeCacheEntry(entry: Omit<DeckCacheEntry, 'timestamp'>): any {
  return {
    papers: entry.papers,
    currentIndex: entry.currentIndex,
    usedQueries: Array.from(entry.usedQueries),
    seenPaperIds: Array.from(entry.seenPaperIds),
  };
}

// Helper to deserialize Sets from storage
export function deserializeCacheEntry(data: any): Omit<DeckCacheEntry, 'timestamp'> {
  return {
    papers: data.papers || [],
    currentIndex: data.currentIndex || 0,
    usedQueries: new Set(data.usedQueries || []),
    seenPaperIds: new Set(data.seenPaperIds || []),
  };
}
