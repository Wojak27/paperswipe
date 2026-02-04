import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'edge';

const FREE_TIER_UPLOAD_LIMIT = 10;

/**
 * Get user's remaining upload credits
 */
export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();

    // Check auth
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Get subscription tier
    const { data: profile } = await supabase
      .from('profiles')
      .select('subscription_tier')
      .eq('user_id', user.id)
      .single();

    const isPro = profile?.subscription_tier === 'pro' || profile?.subscription_tier === 'lifetime' || profile?.subscription_tier === 'ultra';

    // Pro users have unlimited uploads
    if (isPro) {
      return NextResponse.json({
        used: 0,
        limit: -1, // -1 indicates unlimited
        remaining: -1,
        isPro: true,
      });
    }

    // Get upload credits for free tier
    const { data: credits } = await supabase
      .from('user_upload_credits')
      .select('uploads_used, last_upload_at')
      .eq('user_id', user.id)
      .single();

    const used = credits?.uploads_used || 0;

    return NextResponse.json({
      used,
      limit: FREE_TIER_UPLOAD_LIMIT,
      remaining: Math.max(0, FREE_TIER_UPLOAD_LIMIT - used),
      isPro: false,
      lastUploadAt: credits?.last_upload_at || null,
    });
  } catch (error) {
    console.error('Error in /api/user/upload-credits:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
