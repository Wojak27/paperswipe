import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { ArxivPaper } from './arxiv';

interface DeckCacheEntry {
  papers: ArxivPaper[];
  currentIndex: number;
  usedQueries: Set<string>;
  seenPaperIds: Set<string>;
  timestamp: number;
}

interface DeckCacheStore {
  // Cache keyed by deck ID
  caches: Map<string, DeckCacheEntry>;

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
}

// Custom storage implementation for Map and Set serialization
const customStorage = {
  getItem: (name: string) => {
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
    } catch (error) {
      console.error('[DeckCache] Error deserializing cache:', error);
      return null;
    }
  },
  setItem: (name: string, value: any) => {
    try {
      // Serialize Map and Sets
      const data = { ...value };
      if (data.state?.caches) {
        const serializedCaches: any = {};
        for (const [deckId, entry] of data.state.caches.entries()) {
          serializedCaches[deckId] = {
            ...entry,
            usedQueries: Array.from(entry.usedQueries),
            seenPaperIds: Array.from(entry.seenPaperIds),
          };
        }
        data.state.caches = serializedCaches;
      }
      localStorage.setItem(name, JSON.stringify(data));
    } catch (error) {
      console.error('[DeckCache] Error serializing cache:', error);
    }
  },
  removeItem: (name: string) => {
    localStorage.removeItem(name);
  },
};

export const useDeckCache = create<DeckCacheStore>()(
  persist(
    (set, get) => ({
      caches: new Map(),

      getCache: (deckId: string) => {
        const cache = get().caches.get(deckId);

        // Check if cache is still valid (less than 30 minutes old)
        if (cache) {
          const now = Date.now();
          const cacheAge = now - cache.timestamp;
          const maxAge = 30 * 60 * 1000; // 30 minutes

          if (cacheAge > maxAge) {
            // Cache is too old, remove it
            console.log(`[DeckCache] Cache expired for deck ${deckId}, age: ${Math.round(cacheAge / 1000 / 60)} minutes`);
            get().clearCache(deckId);
            return undefined;
          }
        }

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
