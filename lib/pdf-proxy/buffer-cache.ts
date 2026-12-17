/**
 * In-memory cache for fetched PDFs, bounded by total bytes.
 *
 * The PDF proxy used to download a document from the publisher again for every
 * request: every viewer, every reopen, every byte-range pdf.js asked for. That is
 * slow for the reader and is exactly the request pattern that makes publishers
 * answer 429. With this cache each document is downloaded once per server
 * instance and then served from memory.
 *
 * Least-recently-used entries are evicted to stay under `maxBytes`, entries
 * expire after `ttlMs`, and concurrent loads of the same key share one download.
 */
export interface BufferCacheOptions {
  /** Total budget for cached bytes. */
  maxBytes: number;
  /** Largest single entry worth keeping (default: a quarter of maxBytes). */
  maxEntryBytes?: number;
  /** How long an entry stays valid (default: 30 minutes). */
  ttlMs?: number;
}

interface Entry {
  buffer: ArrayBuffer;
  expiresAt: number;
}

export class BufferCache {
  private readonly maxBytes: number;
  private readonly maxEntryBytes: number;
  private readonly ttlMs: number;
  // Map iteration order is insertion order, so the first key is the least
  // recently used one as long as every access re-inserts its key.
  private readonly entries = new Map<string, Entry>();
  private readonly inflight = new Map<string, Promise<ArrayBuffer>>();
  private totalBytes = 0;

  constructor({ maxBytes, maxEntryBytes, ttlMs = 30 * 60 * 1000 }: BufferCacheOptions) {
    this.maxBytes = maxBytes;
    this.maxEntryBytes = maxEntryBytes ?? Math.floor(maxBytes / 4);
    this.ttlMs = ttlMs;
  }

  get(key: string): ArrayBuffer | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (Date.now() >= entry.expiresAt) {
      this.delete(key);
      return undefined;
    }
    // Mark as most recently used.
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.buffer;
  }

  has(key: string): boolean {
    return this.get(key) !== undefined;
  }

  /** Returns false when the buffer is too large to be worth keeping. */
  set(key: string, buffer: ArrayBuffer): boolean {
    this.delete(key);
    if (buffer.byteLength > this.maxEntryBytes || buffer.byteLength > this.maxBytes) return false;

    while (this.totalBytes + buffer.byteLength > this.maxBytes) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.delete(oldest);
    }

    this.entries.set(key, { buffer, expiresAt: Date.now() + this.ttlMs });
    this.totalBytes += buffer.byteLength;
    return true;
  }

  delete(key: string): void {
    const entry = this.entries.get(key);
    if (!entry) return;
    this.totalBytes -= entry.buffer.byteLength;
    this.entries.delete(key);
  }

  clear(): void {
    this.entries.clear();
    this.totalBytes = 0;
  }

  /** The download currently running for `key`, if any. */
  pending(key: string): Promise<ArrayBuffer> | undefined {
    return this.inflight.get(key);
  }

  stats(): { entries: number; bytes: number } {
    return { entries: this.entries.size, bytes: this.totalBytes };
  }

  /**
   * Return the cached buffer, or run `load` once and cache its result.
   * Callers that arrive while a load is running wait for that same load.
   * Failures are not cached.
   */
  async getOrLoad(key: string, load: () => Promise<ArrayBuffer>): Promise<{ buffer: ArrayBuffer; hit: boolean }> {
    const cached = this.get(key);
    if (cached) return { buffer: cached, hit: true };

    let pending = this.inflight.get(key);
    if (!pending) {
      pending = load()
        .then((buffer) => {
          this.set(key, buffer);
          return buffer;
        })
        .finally(() => {
          this.inflight.delete(key);
        });
      this.inflight.set(key, pending);
    }

    return { buffer: await pending, hit: false };
  }
}
