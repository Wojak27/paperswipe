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

/**
 * Increment right swipe quota.
 * Accepts an optional supabase client to reuse across calls.
 */
export async function incrementRightQuota(userId: string, supabase?: SupabaseClient): Promise<boolean> {
  const sb = supabase || await createClient();
  const today = getTodayDateString();

  // Check user's subscription tier
  const { data: profile } = await sb
    .from('profiles')
    .select('subscription_tier')
    .eq('user_id', userId)
    .single();

  const isPro = profile?.subscription_tier === 'pro' || profile?.subscription_tier === 'lifetime' || profile?.subscription_tier === 'ultra';

  // Get current quota (reuse same client)
  const quota = await getUserQuota(userId, sb);

  // Pro users have unlimited quota, but we still track usage
  if (!isPro && quota.rights_used > QUOTA_LIMITS.rights - 1) {
    return false; // Quota exceeded (free tier only)
  }

  // Increment usage counter for both free and pro
  const { error } = await sb
    .from('user_quotas')
    .update({ rights_used: quota.rights_used + 1 })
    .eq('user_id', userId)
    .eq('date', today);

  return !error;
}

/**
 * Increment bookmark quota.
 * Accepts an optional supabase client to reuse across calls.
 */
export async function incrementBookmarkQuota(userId: string, supabase?: SupabaseClient): Promise<boolean> {
  const sb = supabase || await createClient();
  const today = getTodayDateString();

  // Check user's subscription tier
  const { data: profile } = await sb
    .from('profiles')
    .select('subscription_tier')
    .eq('user_id', userId)
    .single();

  const isPro = profile?.subscription_tier === 'pro' || profile?.subscription_tier === 'lifetime' || profile?.subscription_tier === 'ultra';

  // Get current quota (reuse same client)
  const quota = await getUserQuota(userId, sb);

  // Pro users have unlimited quota, but we still track usage
  if (!isPro && quota.bookmarks_used > QUOTA_LIMITS.bookmarks - 1) {
    return false; // Quota exceeded (free tier only)
  }

  // Increment usage counter for both free and pro
  const { error } = await sb
    .from('user_quotas')
    .update({ bookmarks_used: quota.bookmarks_used + 1 })
    .eq('user_id', userId)
    .eq('date', today);

  return !error;
}
