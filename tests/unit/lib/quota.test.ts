import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createSupabaseFake, eqFilter, type Op } from '../../helpers/supabase-fake';

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => {
    throw new Error('tests always pass a client');
  },
}));

import { getUserQuota, incrementRightQuota, incrementBookmarkQuota, QUOTA_LIMITS } from '@/lib/quota';

/**
 * A user_quotas table with real compare-and-set semantics: an update only
 * applies (and only returns a row) when all of its eq() filters match.
 */
function quotaDb(initial: { rights_used: number; bookmarks_used: number } | null, tier = 'free') {
  let row = initial ? { user_id: 'u1', date: '2026-06-15', ...initial } : null;
  const fake = createSupabaseFake({
    profiles: () => ({ data: { subscription_tier: tier } }),
    user_quotas: (op: Op) => {
      if (op.action === 'insert') {
        row = { ...op.values };
        return { data: row };
      }
      if (op.action === 'update') {
        const matches =
          row !== null && op.filters.filter((f) => f[0] === 'eq').every(([, col, val]) => (row as any)[col] === val);
        if (!matches) return { data: [] };
        row = { ...row!, ...op.values };
        return { data: [row] };
      }
      return row ? { data: row } : { data: null, error: { code: 'PGRST116' } };
    },
  });
  return { fake, get row() { return row; } };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-06-15T12:00:00Z'));
});

describe('getUserQuota', () => {
  it("returns today's usage", async () => {
    const db = quotaDb({ rights_used: 3, bookmarks_used: 1 });
    expect(await getUserQuota('u1', db.fake.client)).toEqual({ rights_used: 3, bookmarks_used: 1, limits: QUOTA_LIMITS });
    const read = db.fake.opsFor('user_quotas')[0];
    expect(eqFilter(read, 'user_id')).toBe('u1');
    expect(eqFilter(read, 'date')).toBe('2026-06-15');
  });

  it('creates a zeroed row on the first request of the day', async () => {
    const db = quotaDb(null);
    expect(await getUserQuota('u1', db.fake.client)).toEqual({ rights_used: 0, bookmarks_used: 0, limits: QUOTA_LIMITS });
    expect(db.fake.opsFor('user_quotas', 'insert')[0].values).toEqual({
      user_id: 'u1',
      date: '2026-06-15',
      rights_used: 0,
      bookmarks_used: 0,
    });
  });
});

describe.each([
  ['incrementRightQuota', incrementRightQuota, 'rights_used', QUOTA_LIMITS.rights],
  ['incrementBookmarkQuota', incrementBookmarkQuota, 'bookmarks_used', QUOTA_LIMITS.bookmarks],
] as const)('%s', (_name, increment, column, limit) => {
  const start = (used: number) => ({ rights_used: 0, bookmarks_used: 0, [column]: used });

  it('increments below the limit', async () => {
    const db = quotaDb(start(2));
    expect(await increment('u1', db.fake.client)).toBe(true);
    expect((db.row as any)[column]).toBe(3);
  });

  it('allows the last free action and refuses the one after', async () => {
    const db = quotaDb(start(limit - 1));
    expect(await increment('u1', db.fake.client)).toBe(true);
    expect(await increment('u1', db.fake.client)).toBe(false);
    expect((db.row as any)[column]).toBe(limit);
  });

  it.each(['pro', 'lifetime', 'ultra'])('never refuses %s users but still counts usage', async (tier) => {
    const db = quotaDb(start(limit + 20), tier);
    expect(await increment('u1', db.fake.client)).toBe(true);
    expect((db.row as any)[column]).toBe(limit + 21);
  });

  it('cannot be pushed past the limit by concurrent requests', async () => {
    // Regression: the counter was read, checked, then written back as read + 1.
    // Parallel requests all read the same value, all passed the check and all
    // "succeeded", so a burst of requests bypassed the daily limit.
    const db = quotaDb(start(limit - 2));
    const results = await Promise.all(Array.from({ length: 12 }, () => increment('u1', db.fake.client)));
    expect(results.filter(Boolean)).toHaveLength(2);
    expect((db.row as any)[column]).toBe(limit);
  });

  it('only writes when the stored value is still the one it read', async () => {
    const db = quotaDb(start(1));
    await increment('u1', db.fake.client);
    const update = db.fake.opsFor('user_quotas', 'update')[0];
    expect(eqFilter(update, column)).toBe(1);
    expect(update.values).toEqual({ [column]: 2 });
  });

  it('returns false when the write fails', async () => {
    const fake = createSupabaseFake({
      profiles: () => ({ data: { subscription_tier: 'free' } }),
      user_quotas: (op) =>
        op.action === 'update' ? { error: { message: 'boom' } } : { data: { rights_used: 0, bookmarks_used: 0 } },
    });
    expect(await increment('u1', fake.client)).toBe(false);
  });
});
