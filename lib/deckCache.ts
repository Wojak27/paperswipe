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
    // SSR safety check
    if (typeof window === 'undefined') {
      return null;
    }

    const str = localStorage.getItem(name);
    if (!str) {
      console.log('[DeckCache] No data found in localStorage for:', name);
      return null;
    }

    try {
      const data = JSON.parse(str);
      console.log('[DeckCache] Loaded from localStorage, keys:', Object.keys(data.state?.caches || {}));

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
    } catch (error) {
      console.error('[DeckCache] Error deserializing cache:', error);
      // Clear corrupted data
      localStorage.removeItem(name);
      return null;
    }
  },
  setItem: (name: string, value: any) => {
    // SSR safety check
    if (typeof window === 'undefined') {
      return;
    }

    try {
      // Deep clone to avoid mutating the original
      const data = JSON.parse(JSON.stringify({
        ...value,
        state: {
          ...value.state,
          caches: {}, // Will be replaced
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

      const jsonStr = JSON.stringify(data);
      localStorage.setItem(name, jsonStr);
      console.log('[DeckCache] Saved to localStorage, keys:', Object.keys(data.state?.caches || {}));
    } catch (error) {
      console.error('[DeckCache] Error serializing cache:', error);
    }
  },
  removeItem: (name: string) => {
    if (typeof window === 'undefined') {
      return;
    }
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
        const allCaches = get().caches;
        console.log(`[DeckCache] getCache called for ${deckId}, available keys:`, Array.from(allCaches.keys()));

        const cache = allCaches.get(deckId);

        if (!cache) {
          console.log(`[DeckCache] No cache found for deck ${deckId}`);
          return undefined;
        }

        // Check if cache is still valid (less than 30 minutes old)
        const now = Date.now();
        const cacheAge = now - cache.timestamp;
        const maxAge = 30 * 60 * 1000; // 30 minutes

        if (cacheAge > maxAge) {
          // Cache is too old, remove it
          console.log(`[DeckCache] Cache expired for deck ${deckId}, age: ${Math.round(cacheAge / 1000 / 60)} minutes`);
          get().clearCache(deckId);
          return undefined;
        }

        console.log(`[DeckCache] Cache hit for deck ${deckId}, ${cache.papers.length} papers, age: ${Math.round(cacheAge / 1000)} seconds`);
        return cache;
      },

      saveCache: (deckId: string, entry) => {
        set((state) => {
          const newCaches = new Map(state.caches);
          newCaches.set(deckId, {
            ...entry,
            timestamp: Date.now(),
          });
          console.log(`[DeckCache] Saved to localStorage: deck ${deckId}, ${entry.papers.length} papers, index ${entry.currentIndex}`);
          return { caches: newCaches };
        });
      },

      clearCache: (deckId: string) => {
        set((state) => {
          const newCaches = new Map(state.caches);
          newCaches.delete(deckId);
          console.log(`[DeckCache] Cleared cache for deck ${deckId}`);
          return { caches: newCaches };
        });
      },

      clearAllCaches: () => {
        console.log(`[DeckCache] Cleared all caches`);
        set({ caches: new Map() });
      },

      clearOldCaches: () => {
        set((state) => {
          const now = Date.now();
          const maxAge = 30 * 60 * 1000; // 30 minutes
          const newCaches = new Map(state.caches);
          let clearedCount = 0;

          for (const [deckId, cache] of newCaches.entries()) {
            const cacheAge = now - cache.timestamp;
            if (cacheAge > maxAge) {
              newCaches.delete(deckId);
              clearedCount++;
            }
          }

          if (clearedCount > 0) {
            console.log(`[DeckCache] Cleared ${clearedCount} expired caches`);
          }

          return { caches: newCaches };
        });
      },
    }),
    {
      name: 'deck-cache-storage',
      storage: customStorage as any,
      onRehydrateStorage: () => (state) => {
        console.log('[DeckCache] Hydration complete, caches:', state?.caches?.size || 0);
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
