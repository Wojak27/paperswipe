import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getUserQuota, QUOTA_LIMITS } from '@/lib/quota';

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();

    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      // Anonymous user
      return NextResponse.json({
        rights_used: 0,
        bookmarks_used: 0,
        limits: QUOTA_LIMITS,
      });
    }

    const quota = await getUserQuota(user.id);

    return NextResponse.json(quota);
  } catch (error) {
    console.error('Error in /api/quota:', error);
    return NextResponse.json(
      { error: 'Failed to get quota' },
      { status: 500 }
    );
  }
}
