import { createClient } from './supabase/server';
import { SupabaseClient } from '@supabase/supabase-js';

export interface UserStreak {
  user_id: string;
  current_streak: number;
  longest_streak: number;
  last_swipe_date: string | null;
  total_swipes: number;
  created_at: string;
  updated_at: string;
}

/**
 * Get user's streak data.
 * Accepts an optional supabase client to reuse across calls.
 */
export async function getUserStreak(userId: string, supabase?: SupabaseClient): Promise<UserStreak | null> {
  const sb = supabase || await createClient();

  const { data, error } = await sb
    .from('user_streaks')
    .select('*')
    .eq('user_id', userId)
    .single();

  if (error && error.code !== 'PGRST116') {
    // PGRST116 = not found, which is okay
    console.error('Error fetching streak:', error);
    return null;
  }

  return data;
}

/**
 * Update user streak when they swipe a paper.
 * Accepts an optional supabase client to reuse across calls.
 */
export async function updateStreak(userId: string, supabase?: SupabaseClient): Promise<UserStreak | null> {
  const sb = supabase || await createClient();
  const today = new Date().toISOString().split('T')[0]; // YYYY-MM-DD

  // Get existing streak (reuse same client)
  const existing = await getUserStreak(userId, sb);

  if (!existing) {
    // Create new streak
    const { data, error } = await sb
      .from('user_streaks')
      .insert({
        user_id: userId,
        current_streak: 1,
        longest_streak: 1,
        last_swipe_date: today,
        total_swipes: 1,
      })
      .select()
      .single();

    if (error) {
      console.error('Error creating streak:', error);
      return null;
    }

    return data;
  }

  // Check if already swiped today
  if (existing.last_swipe_date === today) {
    // Already counted for today, just increment total
    const { data } = await sb
      .from('user_streaks')
      .update({
        total_swipes: existing.total_swipes + 1,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', userId)
      .select()
      .single();

    return data || existing;
  }

  // Calculate days difference
  const lastDate = new Date(existing.last_swipe_date || today);
  const todayDate = new Date(today);
  const daysDiff = Math.floor((todayDate.getTime() - lastDate.getTime()) / (1000 * 60 * 60 * 24));

  let newStreak = existing.current_streak;

  if (daysDiff === 1) {
    // Consecutive day - increment streak
    newStreak = existing.current_streak + 1;
  } else if (daysDiff > 1) {
    // Streak broken - reset to 1
    newStreak = 1;
  }
  // A swipe today always means a streak of at least one day (covers rows that
  // were created without a last_swipe_date).
  newStreak = Math.max(1, newStreak);

  const newLongest = Math.max(existing.longest_streak, newStreak);

  const { data, error } = await sb
    .from('user_streaks')
    .update({
      current_streak: newStreak,
      longest_streak: newLongest,
      last_swipe_date: today,
      total_swipes: existing.total_swipes + 1,
      updated_at: new Date().toISOString(),
    })
    .eq('user_id', userId)
    .select()
    .single();

  if (error) {
    console.error('Error updating streak:', error);
    return existing;
  }

  return data;
}

/**
 * Check if streak will break tomorrow (for reminders)
 */
export function willStreakBreakTomorrow(streak: UserStreak | null): boolean {
  if (!streak || !streak.last_swipe_date) return false;

  const today = new Date().toISOString().split('T')[0];
  return streak.last_swipe_date !== today;
}
