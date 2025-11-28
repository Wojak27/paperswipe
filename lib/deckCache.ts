import { create } from 'zustand';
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

export const useDeckCache = create<DeckCacheStore>((set, get) => ({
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
      const maxAge = 30 * 60 * 1000; // 30 minutes
      const newCaches = new Map(state.caches);

      for (const [deckId, cache] of newCaches.entries()) {
        const cacheAge = now - cache.timestamp;
        if (cacheAge > maxAge) {
          newCaches.delete(deckId);
        }
      }

      return { caches: newCaches };
    });
  },
}));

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
