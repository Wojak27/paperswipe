import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { incrementRightQuota, incrementBookmarkQuota, getUserQuota } from '@/lib/quota';
import { updateStreak, getUserStreak } from '@/lib/streaks';
import { updateExplorationStats } from '@/lib/exploration';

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
    const { paperId, action, paper, isExploration } = body;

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

    // First, ensure the paper exists in the database
    if (paper) {
      const { error: paperError } = await supabase
        .from('papers')
        .upsert({
          id: paper.id,
          version: paper.version || 1,
          title: paper.title || 'Untitled',
          abstract: paper.abstract || '',
          authorships: paper.authorships || [],
          categories: paper.categories || [],
          published_at: paper.publication_date || new Date().toISOString(), // Correct property is publication_date
          pdf_url: paper.pdf_url || paper.open_access?.oa_url || '',
          abs_url: paper.abs_url || paper.id,
          code_url: paper.code_url || null,
          preview_url: paper.preview_url || null,
          openalex_data: paper,
        }, {
          onConflict: 'id', // Don't overwrite if paper already exists
          ignoreDuplicates: true,
        });

      if (paperError) {
        console.error('Error upserting paper:', paperError);
        // Continue anyway - paper might already exist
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

    // Update streak for hot swipes (only count hot as engagement)
    let streak = null;
    if (action === 'hot') {
      streak = await updateStreak(user.id);
    } else {
      // Just get current streak for display
      streak = await getUserStreak(user.id);
    }

    // Update exploration stats if this was an exploration paper
    if (isExploration && paper && paper.categories) {
      const wasPositive = action === 'hot' || action === 'bookmark';
      try {
        await updateExplorationStats(user.id, paperId, paper.categories, wasPositive);
      } catch (explorationError) {
        console.error('Error updating exploration stats:', explorationError);
        // Don't fail the request if exploration tracking fails
      }
    }

    // Return updated quota and streak
    const quota = await getUserQuota(user.id);

    // Get subscription tier
    const { data: profile } = await supabase
      .from('profiles')
      .select('subscription_tier')
      .eq('user_id', user.id)
      .single();

    return NextResponse.json({
      success: true,
      quota: {
        ...quota,
        subscription_tier: profile?.subscription_tier || 'free',
      },
      streak: streak ? {
        current: streak.current_streak,
        longest: streak.longest_streak,
        total: streak.total_swipes,
      } : null,
    });
  } catch (error) {
    console.error('Error in /api/interactions:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
