import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getUserStreak } from '@/lib/streaks';

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();

    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({
        streak: null,
      });
    }

    const streak = await getUserStreak(user.id);

    return NextResponse.json({
      streak: streak ? {
        current: streak.current_streak,
        longest: streak.longest_streak,
        total: streak.total_swipes,
      } : null,
    });
  } catch (error) {
    console.error('Error fetching streak:', error);
    return NextResponse.json(
      { error: 'Failed to fetch streak' },
      { status: 500 }
    );
  }
}
