// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { getWorkCache, setWorkCache, clearWorkCache } from '@/lib/workCache';
import { cn } from '@/lib/utils';
import { useAuthStore, useQuotaStore } from '@/lib/store';

describe('workCache', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-15T12:00:00Z'));
  });

  it('round-trips values per work and kind', () => {
    setWorkCache('W1', 'annotations', [{ id: 1 }]);
    setWorkCache('W1', 'sources', { ok: true });
    expect(getWorkCache('W1', 'annotations')).toEqual([{ id: 1 }]);
    expect(getWorkCache('W1', 'sources')).toEqual({ ok: true });
    expect(getWorkCache('W2', 'annotations')).toBeNull();
  });

  it('expires entries after the TTL and removes them', () => {
    setWorkCache('W1', 'k', 'v');
    vi.advanceTimersByTime(10 * 60 * 1000);
    expect(getWorkCache('W1', 'k')).toBe('v');
    vi.advanceTimersByTime(1);
    expect(getWorkCache('W1', 'k')).toBeNull();
    expect(sessionStorage.getItem('wc:W1:k')).toBeNull();
  });

  it('honours a custom TTL', () => {
    setWorkCache('W1', 'k', 'v');
    vi.advanceTimersByTime(1001);
    expect(getWorkCache('W1', 'k', 1000)).toBeNull();
  });

  it('clears a single entry', () => {
    setWorkCache('W1', 'a', 1);
    setWorkCache('W1', 'b', 2);
    clearWorkCache('W1', 'a');
    expect(getWorkCache('W1', 'a')).toBeNull();
    expect(getWorkCache('W1', 'b')).toBe(2);
  });

  it('treats corrupt entries as a miss and survives a full or blocked store', () => {
    sessionStorage.setItem('wc:W1:k', '{not json');
    expect(getWorkCache('W1', 'k')).toBeNull();

    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('QuotaExceededError');
    });
    expect(() => setWorkCache('W1', 'k', 'v')).not.toThrow();
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => clearWorkCache('W1', 'k')).not.toThrow();
  });
});

describe('cn', () => {
  it('joins class names and lets later Tailwind utilities win', () => {
    expect(cn('px-2', false && 'hidden', undefined, 'py-1')).toBe('px-2 py-1');
    expect(cn('max-w-md p-6', 'max-w-lg p-0')).toBe('max-w-lg p-0');
  });
});

describe('stores', () => {
  it('derives isAuthenticated from the user', () => {
    useAuthStore.getState().setUser({ id: 'u1', email: 'a@b.c' });
    expect(useAuthStore.getState()).toMatchObject({ isAuthenticated: true, user: { id: 'u1' } });
    useAuthStore.getState().setUser(null);
    expect(useAuthStore.getState()).toMatchObject({ isAuthenticated: false, user: null });
  });

  it('tracks quota usage and defaults the tier to free', () => {
    useQuotaStore.getState().setQuota(4, 2, 'pro');
    expect(useQuotaStore.getState()).toMatchObject({ rightsUsed: 4, bookmarksUsed: 2, subscriptionTier: 'pro' });
    useQuotaStore.getState().setQuota(1, 0);
    expect(useQuotaStore.getState().subscriptionTier).toBe('free');
    expect(useQuotaStore.getState()).toMatchObject({ rightsLimit: 10, bookmarksLimit: 5 });
  });
});
