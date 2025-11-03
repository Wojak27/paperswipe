import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { incrementRightQuota, incrementBookmarkQuota, getUserQuota } from '@/lib/quota';

export async function POST(request: NextRequest) {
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

    const body = await request.json();
    const { paperId, action } = body;

    if (!paperId || !action) {
      return NextResponse.json(
        { error: 'Missing paperId or action' },
        { status: 400 }
      );
    }

    if (!['hot', 'skip', 'bookmark'].includes(action)) {
      return NextResponse.json(
        { error: 'Invalid action' },
        { status: 400 }
      );
    }

    // Check quota for hot and bookmark
    if (action === 'hot') {
      const canIncrement = await incrementRightQuota(user.id);
      if (!canIncrement) {
        return NextResponse.json(
          { error: 'Quota exceeded', reason: 'quota' },
          { status: 402 }
        );
      }
    } else if (action === 'bookmark') {
      const canIncrement = await incrementBookmarkQuota(user.id);
      if (!canIncrement) {
        return NextResponse.json(
          { error: 'Bookmark quota exceeded', reason: 'quota' },
          { status: 402 }
        );
      }
    }

    // Upsert interaction (last action wins)
    const { error: interactionError } = await supabase
      .from('interactions')
      .upsert({
        user_id: user.id,
        paper_id: paperId,
        action,
        created_at: new Date().toISOString(),
      });

    if (interactionError) {
      console.error('Error upserting interaction:', interactionError);
      return NextResponse.json(
        { error: 'Failed to save interaction' },
        { status: 500 }
      );
    }

    // Return updated quota
    const quota = await getUserQuota(user.id);

    return NextResponse.json({
      success: true,
      quota,
    });
  } catch (error) {
    console.error('Error in /api/interactions:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
