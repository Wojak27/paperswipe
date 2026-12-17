import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BufferCache } from '@/lib/pdf-proxy/buffer-cache';

const bytes = (n: number, fill = 1) => new Uint8Array(n).fill(fill).buffer;
const MB = 1024 * 1024;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-06-15T12:00:00Z'));
});

describe('BufferCache', () => {
  it('stores and returns buffers by key', () => {
    const cache = new BufferCache({ maxBytes: 10 * MB });
    expect(cache.get('a')).toBeUndefined();
    const buf = bytes(100);
    expect(cache.set('a', buf)).toBe(true);
    expect(cache.get('a')).toBe(buf);
    expect(cache.has('a')).toBe(true);
    expect(cache.stats()).toEqual({ entries: 1, bytes: 100 });
  });

  it('evicts the least recently used entries to stay under the byte budget', () => {
    const cache = new BufferCache({ maxBytes: 300, maxEntryBytes: 300 });
    cache.set('a', bytes(100));
    cache.set('b', bytes(100));
    cache.set('c', bytes(100));
    cache.get('a'); // a is now the most recently used
    cache.set('d', bytes(150)); // needs room: b and c go, a stays

    expect(cache.has('a')).toBe(true);
    expect(cache.has('b')).toBe(false);
    expect(cache.has('c')).toBe(false);
    expect(cache.has('d')).toBe(true);
    expect(cache.stats().bytes).toBe(250);
  });

  it('refuses entries larger than the per-entry limit instead of flushing the cache for them', () => {
    const cache = new BufferCache({ maxBytes: 1000, maxEntryBytes: 400 });
    cache.set('small', bytes(100));
    expect(cache.set('huge', bytes(401))).toBe(false);
    expect(cache.has('huge')).toBe(false);
    expect(cache.has('small')).toBe(true);
  });

  it('replaces an existing key without double counting its size', () => {
    const cache = new BufferCache({ maxBytes: 1000, maxEntryBytes: 1000 });
    cache.set('a', bytes(400));
    cache.set('a', bytes(100));
    expect(cache.stats()).toEqual({ entries: 1, bytes: 100 });
  });

  it('expires entries after the TTL', () => {
    const cache = new BufferCache({ maxBytes: 1000, ttlMs: 60_000 });
    cache.set('a', bytes(10));
    vi.advanceTimersByTime(59_999);
    expect(cache.has('a')).toBe(true);
    vi.advanceTimersByTime(2);
    expect(cache.get('a')).toBeUndefined();
    expect(cache.stats()).toEqual({ entries: 0, bytes: 0 });
  });

  it('deletes and clears', () => {
    const cache = new BufferCache({ maxBytes: 1000 });
    cache.set('a', bytes(10));
    cache.set('b', bytes(10));
    cache.delete('a');
    expect(cache.has('a')).toBe(false);
    cache.clear();
    expect(cache.stats()).toEqual({ entries: 0, bytes: 0 });
  });

  describe('getOrLoad', () => {
    it('loads once, then serves from memory', async () => {
      const cache = new BufferCache({ maxBytes: 10 * MB });
      const load = vi.fn(async () => bytes(50));

      const first = await cache.getOrLoad('k', load);
      const second = await cache.getOrLoad('k', load);

      expect(load).toHaveBeenCalledTimes(1);
      expect(first).toEqual({ buffer: expect.any(ArrayBuffer), hit: false });
      expect(second.hit).toBe(true);
      expect(second.buffer).toBe(first.buffer);
    });

    it('shares one in-flight load between concurrent callers', async () => {
      // This is what collapses a burst of requests for the same PDF into a
      // single upstream download.
      const cache = new BufferCache({ maxBytes: 10 * MB });
      let release!: (b: ArrayBuffer) => void;
      const load = vi.fn(() => new Promise<ArrayBuffer>((resolve) => (release = resolve)));

      const callers = [cache.getOrLoad('k', load), cache.getOrLoad('k', load), cache.getOrLoad('k', load)];
      release(bytes(10));
      const results = await Promise.all(callers);

      expect(load).toHaveBeenCalledTimes(1);
      expect(new Set(results.map((r) => r.buffer)).size).toBe(1);
    });

    it('does not cache failures, so the next caller retries', async () => {
      const cache = new BufferCache({ maxBytes: 10 * MB });
      const load = vi
        .fn<() => Promise<ArrayBuffer>>()
        .mockRejectedValueOnce(new Error('upstream down'))
        .mockResolvedValueOnce(bytes(10));

      await expect(cache.getOrLoad('k', load)).rejects.toThrow('upstream down');
      await expect(cache.getOrLoad('k', load)).resolves.toMatchObject({ hit: false });
      expect(load).toHaveBeenCalledTimes(2);
    });

    it('still returns a buffer that is too large to keep', async () => {
      const cache = new BufferCache({ maxBytes: 100, maxEntryBytes: 50 });
      const result = await cache.getOrLoad('big', async () => bytes(80));
      expect(result.buffer.byteLength).toBe(80);
      expect(cache.has('big')).toBe(false);
    });
  });
});
