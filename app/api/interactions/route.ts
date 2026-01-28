import { NextRequest, NextResponse } from 'next/server';
import { createClientFromRequest } from '@/lib/supabase/server';
import { createClient as createServiceClient } from '@supabase/supabase-js';
import { incrementRightQuota, incrementBookmarkQuota, getUserQuota } from '@/lib/quota';
import { updateStreak, getUserStreak } from '@/lib/streaks';


export async function POST(request: NextRequest) {
  try {
    const supabase = await createClientFromRequest(request);

    // Check auth
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { paperId, action, paper } = body;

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

    // Extract short ID from full OpenAlex URL
    const shortId = paperId.replace(/^https:\/\/openalex\.org\//, '');

    // Use service role client to bypass RLS for works table (requires service_role for writes)
    const supabaseAdmin = createServiceClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false } }
    );

    // First, ensure the work exists in the database
    if (paper) {
      const { error: workError } = await supabaseAdmin
        .from('works')
        .upsert({
          id: shortId,
          doi: paper.doi || null,
          title: paper.title || 'Untitled',
          abstract: paper.abstract || null,
          publication_date: paper.publication_date || null,
          publication_year: paper.publication_year || null,
          type: paper.type || null,
          language: paper.language || null,
          cited_by_count: paper.cited_by_count || 0,
          is_retracted: paper.is_retracted || false,
          is_oa: paper.open_access?.is_oa || false,
          oa_status: paper.open_access?.oa_status || null,
          oa_url: paper.open_access?.oa_url || null,
          pdf_url: paper.primary_location?.pdf_url || paper.open_access?.oa_url || null,
          openalex_data: paper,
          last_updated_at: new Date().toISOString(),
        }, {
          onConflict: 'id',
          ignoreDuplicates: true,
        });

      if (workError) {
        console.error('Error upserting work:', workError);
        // Continue anyway - work might already exist
      }

      // Extract authors, sources, references, and related works to populate junction tables
      // These functions are idempotent (use ON CONFLICT DO NOTHING)
      await supabaseAdmin.rpc('extract_work_authors', {
        p_work_id: shortId,
        p_openalex_data: paper
      });

      await supabaseAdmin.rpc('extract_work_sources', {
        p_work_id: shortId,
        p_openalex_data: paper
      });

      await supabaseAdmin.rpc('extract_work_references', {
        p_work_id: shortId,
        p_openalex_data: paper
      });

      await supabaseAdmin.rpc('extract_work_related', {
        p_work_id: shortId,
        p_openalex_data: paper
      });
    }

    // Upsert interaction (last action wins) - use new work_interactions table
    const { error: interactionError } = await supabase
      .from('work_interactions')
      .upsert({
        user_id: user.id,
        work_id: shortId,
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
