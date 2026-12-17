import { createClient } from '@/lib/supabase/server';
import { getTodayDateString } from './time';
import { SupabaseClient } from '@supabase/supabase-js';

export const QUOTA_LIMITS = {
  rights: 10,
  bookmarks: 5,
} as const;

export interface UserQuota {
  rights_used: number;
  bookmarks_used: number;
  limits: typeof QUOTA_LIMITS;
}

/**
 * Get or create today's quota for a user.
 * Accepts an optional supabase client to avoid creating a new one per call.
 */
export async function getUserQuota(userId: string, supabase?: SupabaseClient): Promise<UserQuota> {
  const sb = supabase || await createClient();
  const today = getTodayDateString();

  const { data, error } = await sb
    .from('user_quotas')
    .select('*')
    .eq('user_id', userId)
    .eq('date', today)
    .single();

  if (error || !data) {
    // Create new quota entry for today
    const { data: newData } = await sb
      .from('user_quotas')
      .insert({
        user_id: userId,
        date: today,
        rights_used: 0,
        bookmarks_used: 0,
      })
      .select()
      .single();

    return {
      rights_used: newData?.rights_used || 0,
      bookmarks_used: newData?.bookmarks_used || 0,
      limits: QUOTA_LIMITS,
    };
  }

  return {
    rights_used: data.rights_used,
    bookmarks_used: data.bookmarks_used,
    limits: QUOTA_LIMITS,
  };
}

const UNLIMITED_TIERS = new Set(['pro', 'lifetime', 'ultra']);
const MAX_INCREMENT_ATTEMPTS = 5;

/**
 * Count one more use of a daily quota. Returns false when a free-tier user is
 * already at the limit (or the write fails).
 *
 * The write is a compare-and-set: it only applies while the stored counter still
 * holds the value that was just read and checked. Reading, checking and then
 * writing `read + 1` unconditionally let a burst of parallel requests all pass
 * the check with the same stale value and bypass the limit.
 */
async function incrementQuota(
  userId: string,
  column: 'rights_used' | 'bookmarks_used',
  limit: number,
  supabase?: SupabaseClient
): Promise<boolean> {
  const sb = supabase || await createClient();
  const today = getTodayDateString();

  // Check user's subscription tier
  const { data: profile } = await sb
    .from('profiles')
    .select('subscription_tier')
    .eq('user_id', userId)
    .single();

  // Paid tiers have unlimited quota, but usage is still tracked
  const isUnlimited = UNLIMITED_TIERS.has(profile?.subscription_tier);

  for (let attempt = 0; attempt < MAX_INCREMENT_ATTEMPTS; attempt++) {
    // Get current quota (reuse same client)
    const quota = await getUserQuota(userId, sb);
    const used = quota[column];

    if (!isUnlimited && used >= limit) {
      return false; // Quota exceeded (free tier only)
    }

    const { data, error } = await sb
      .from('user_quotas')
      .update({ [column]: used + 1 })
      .eq('user_id', userId)
      .eq('date', today)
      .eq(column, used)
      .select(column);

    if (error) return false;
    if (data && data.length > 0) return true;
    // Another request changed the counter in between: re-read and try again.
  }

  return false;
}

/**
 * Increment right swipe quota.
 * Accepts an optional supabase client to reuse across calls.
 */
export async function incrementRightQuota(userId: string, supabase?: SupabaseClient): Promise<boolean> {
  return incrementQuota(userId, 'rights_used', QUOTA_LIMITS.rights, supabase);
}

/**
 * Increment bookmark quota.
 * Accepts an optional supabase client to reuse across calls.
 */
export async function incrementBookmarkQuota(userId: string, supabase?: SupabaseClient): Promise<boolean> {
  return incrementQuota(userId, 'bookmarks_used', QUOTA_LIMITS.bookmarks, supabase);
}
