import { NextRequest, NextResponse } from 'next/server';
import { createClientFromRequest } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/server';
import { stripOpenAlexData } from '@/lib/openalex';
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
    const { paperId, action, paper, s2Data } = body;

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

    // Check quota for hot and bookmark (pass supabase client to reuse)
    if (action === 'hot') {
      const canIncrement = await incrementRightQuota(user.id, supabase);
      if (!canIncrement) {
        return NextResponse.json(
          { error: 'Quota exceeded', reason: 'quota' },
          { status: 402 }
        );
      }
    } else if (action === 'bookmark') {
      const canIncrement = await incrementBookmarkQuota(user.id, supabase);
      if (!canIncrement) {
        return NextResponse.json(
          { error: 'Bookmark quota exceeded', reason: 'quota' },
          { status: 402 }
        );
      }
    }

    // Extract short ID from full OpenAlex URL
    const shortId = paperId.replace(/^https:\/\/openalex\.org\//, '');

    // Use singleton admin client (reused across requests)
    const supabaseAdmin = getAdminClient();

    // First, ensure the work exists in the database
    if (paper) {
      // Merge S2 data into openalex_data for enriched storage
      const strippedData = stripOpenAlexData(paper);
      const enrichedData = s2Data
        ? { ...strippedData, s2: s2Data }
        : strippedData;

      // Use higher citation count between OpenAlex and S2
      const citedByCount = Math.max(
        paper.cited_by_count || 0,
        s2Data?.citationCount || 0
      );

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
          cited_by_count: citedByCount,
          is_retracted: paper.is_retracted || false,
          is_oa: paper.open_access?.is_oa || false,
          oa_status: paper.open_access?.oa_status || null,
          oa_url: paper.open_access?.oa_url || null,
          pdf_url: paper.primary_location?.pdf_url || paper.open_access?.oa_url || null,
          openalex_data: enrichedData,
          last_updated_at: new Date().toISOString(),
        }, {
          onConflict: 'id',
          ignoreDuplicates: true,
        });

      if (workError) {
        console.error('Error upserting work:', workError);
        // Continue anyway - work might already exist
      }

      // Extract authors, sources, references, and related works in parallel
      // These functions are idempotent (use ON CONFLICT DO NOTHING)
      await Promise.all([
        supabaseAdmin.rpc('extract_work_authors', {
          p_work_id: shortId,
          p_openalex_data: paper
        }),
        supabaseAdmin.rpc('extract_work_sources', {
          p_work_id: shortId,
          p_openalex_data: paper
        }),
        supabaseAdmin.rpc('extract_work_references', {
          p_work_id: shortId,
          p_openalex_data: paper
        }),
        supabaseAdmin.rpc('extract_work_related', {
          p_work_id: shortId,
          p_openalex_data: paper
        }),
      ]);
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

    // Fetch streak and quota in parallel, reusing same client
    const [streak, quota, { data: profile }] = await Promise.all([
      action === 'hot'
        ? updateStreak(user.id, supabase)
        : getUserStreak(user.id, supabase),
      getUserQuota(user.id, supabase),
      supabase
        .from('profiles')
        .select('subscription_tier')
        .eq('user_id', user.id)
        .single(),
    ]);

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
