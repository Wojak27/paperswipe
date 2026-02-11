/**
 * Persistent local cache for work metadata (uploaded-pdf, approved-sources, source-tests, annotations).
 * Uses sessionStorage so it survives HMR and SPA navigation, but clears on tab close.
 * For PDF blobs, use the IndexedDB cache in lib/pdfCache.tsx instead.
 */

const PREFIX = 'wc:';
const DEFAULT_TTL = 10 * 60 * 1000; // 10 minutes

interface CacheEntry<T> {
  data: T;
  ts: number;
}

function key(workId: string, kind: string): string {
  return `${PREFIX}${workId}:${kind}`;
}

export function getWorkCache<T>(workId: string, kind: string, ttl = DEFAULT_TTL): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(key(workId, kind));
    if (!raw) return null;
    const entry: CacheEntry<T> = JSON.parse(raw);
    if (Date.now() - entry.ts > ttl) {
      sessionStorage.removeItem(key(workId, kind));
      return null;
    }
    return entry.data;
  } catch {
    return null;
  }
}

export function setWorkCache<T>(workId: string, kind: string, data: T): void {
  if (typeof window === 'undefined') return;
  try {
    const entry: CacheEntry<T> = { data, ts: Date.now() };
    sessionStorage.setItem(key(workId, kind), JSON.stringify(entry));
  } catch {
    // sessionStorage full or unavailable — silently ignore
  }
}

export function clearWorkCache(workId: string, kind: string): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.removeItem(key(workId, kind));
  } catch {
    // ignore
  }
}
