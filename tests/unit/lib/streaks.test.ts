import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createSupabaseFake, type Op } from '../../helpers/supabase-fake';

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => {
    throw new Error('tests always pass a client');
  },
}));

import { getUserStreak, updateStreak, willStreakBreakTomorrow, type UserStreak } from '@/lib/streaks';

const streak = (over: Partial<UserStreak> = {}): UserStreak => ({
  user_id: 'u1',
  current_streak: 3,
  longest_streak: 5,
  last_swipe_date: '2026-06-14',
  total_swipes: 40,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-06-14T00:00:00Z',
  ...over,
});

function streakDb(initial: UserStreak | null) {
  let row = initial;
  const fake = createSupabaseFake({
    user_streaks: (op: Op) => {
      if (op.action === 'insert') row = { ...streak(), ...op.values };
      if (op.action === 'update') row = { ...row!, ...op.values };
      return row ? { data: row } : { data: null, error: { code: 'PGRST116' } };
    },
  });
  return { fake, get row() { return row; } };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-06-15T12:00:00Z'));
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('getUserStreak', () => {
  it('returns the stored streak', async () => {
    expect(await getUserStreak('u1', streakDb(streak()).fake.client)).toMatchObject({ current_streak: 3 });
  });
  it('returns null when there is none yet', async () => {
    expect(await getUserStreak('u1', streakDb(null).fake.client)).toBeNull();
  });
  it('returns null on a real database error', async () => {
    const fake = createSupabaseFake({ user_streaks: () => ({ data: null, error: { code: '500', message: 'down' } }) });
    expect(await getUserStreak('u1', fake.client)).toBeNull();
  });
});

describe('updateStreak', () => {
  it('starts a streak on the first swipe ever', async () => {
    const db = streakDb(null);
    await updateStreak('u1', db.fake.client);
    expect(db.fake.opsFor('user_streaks', 'insert')[0].values).toEqual({
      user_id: 'u1',
      current_streak: 1,
      longest_streak: 1,
      last_swipe_date: '2026-06-15',
      total_swipes: 1,
    });
  });

  it('extends the streak when the last swipe was yesterday', async () => {
    const db = streakDb(streak({ current_streak: 5, longest_streak: 5 }));
    const result = await updateStreak('u1', db.fake.client);
    expect(result).toMatchObject({ current_streak: 6, longest_streak: 6, last_swipe_date: '2026-06-15', total_swipes: 41 });
  });

  it('keeps the longest streak when the current one is shorter', async () => {
    const result = await updateStreak('u1', streakDb(streak({ current_streak: 2, longest_streak: 9 })).fake.client);
    expect(result).toMatchObject({ current_streak: 3, longest_streak: 9 });
  });

  it('only bumps the total for further swipes on the same day', async () => {
    const db = streakDb(streak({ last_swipe_date: '2026-06-15' }));
    const result = await updateStreak('u1', db.fake.client);
    expect(result).toMatchObject({ current_streak: 3, total_swipes: 41 });
    expect(db.fake.opsFor('user_streaks', 'update')[0].values).not.toHaveProperty('current_streak');
  });

  it('resets to 1 after a missed day', async () => {
    const result = await updateStreak('u1', streakDb(streak({ last_swipe_date: '2026-06-12' })).fake.client);
    expect(result).toMatchObject({ current_streak: 1, longest_streak: 5 });
  });

  it('counts today as day 1 for a row that has never recorded a swipe date', async () => {
    // Regression: with last_swipe_date null the streak stayed at its stored
    // value, so a zeroed row remained at 0 after the user swiped.
    const result = await updateStreak(
      'u1',
      streakDb(streak({ last_swipe_date: null, current_streak: 0, longest_streak: 0, total_swipes: 0 })).fake.client,
    );
    expect(result).toMatchObject({ current_streak: 1, longest_streak: 1, total_swipes: 1 });
  });

  it('returns the previous state if the update fails', async () => {
    const existing = streak();
    let calls = 0;
    const fake = createSupabaseFake({
      user_streaks: () => (calls++ === 0 ? { data: existing } : { data: null, error: { message: 'boom' } }),
    });
    expect(await updateStreak('u1', fake.client)).toBe(existing);
  });

  it('returns null if creating the first streak fails', async () => {
    const fake = createSupabaseFake({
      user_streaks: (op) => (op.action === 'insert' ? { data: null, error: { message: 'boom' } } : { data: null, error: { code: 'PGRST116' } }),
    });
    expect(await updateStreak('u1', fake.client)).toBeNull();
  });
});

describe('willStreakBreakTomorrow', () => {
  it('is true only when there is a streak and no swipe yet today', () => {
    expect(willStreakBreakTomorrow(streak({ last_swipe_date: '2026-06-14' }))).toBe(true);
    expect(willStreakBreakTomorrow(streak({ last_swipe_date: '2026-06-15' }))).toBe(false);
    expect(willStreakBreakTomorrow(streak({ last_swipe_date: null }))).toBe(false);
    expect(willStreakBreakTomorrow(null)).toBe(false);
  });
});
