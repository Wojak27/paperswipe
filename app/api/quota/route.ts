import { NextRequest, NextResponse } from 'next/server';
import { createClientFromRequest } from '@/lib/supabase/server';
import { getUserQuota, QUOTA_LIMITS } from '@/lib/quota';

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClientFromRequest(request);

    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      // Anonymous user
      return NextResponse.json({
        rights_used: 0,
        bookmarks_used: 0,
        limits: QUOTA_LIMITS,
        subscription_tier: 'free',
      });
    }

    // Get subscription tier
    const { data: profile } = await supabase
      .from('profiles')
      .select('subscription_tier')
      .eq('user_id', user.id)
      .single();

    const quota = await getUserQuota(user.id);

    return NextResponse.json({
      ...quota,
      subscription_tier: profile?.subscription_tier || 'free',
    });
  } catch (error) {
    console.error('Error in /api/quota:', error);
    return NextResponse.json(
      { error: 'Failed to get quota' },
      { status: 500 }
    );
  }
}
