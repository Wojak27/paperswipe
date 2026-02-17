import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { stripOpenAlexData } from '@/lib/openalex';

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

    // Support both single and batch formats:
    // Single: { paperId, paper }
    // Batch:  { papers: [{ paperId, paper }, ...] }
    const items: { paperId: string; paper?: any }[] = body.papers
      ? body.papers
      : body.paperId
        ? [{ paperId: body.paperId, paper: body.paper }]
        : [];

    if (items.length === 0) {
      return NextResponse.json(
        { error: 'Missing paperId or papers array' },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const today = now.split('T')[0];

    // Batch upsert works for papers that include the full object
    const workRows = items
      .filter(item => item.paper)
      .map(item => {
        const paper = item.paper;
        const shortId = paper.id.replace(/^https:\/\/openalex\.org\//, '');
        return {
          id: shortId,
          doi: paper.doi || null,
          title: paper.title,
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
          openalex_data: stripOpenAlexData(paper),
          last_updated_at: now,
        };
      });

    if (workRows.length > 0) {
      const { error: workError } = await supabase
        .from('works')
        .upsert(workRows, {
          onConflict: 'id',
          ignoreDuplicates: true,
        });

      if (workError) {
        console.error('Error batch upserting works:', workError);
      }
    }

    // Batch upsert impressions
    const impressionRows = items.map(item => ({
      user_id: user.id,
      paper_id: item.paperId,
      shown_date: today,
      shown_at: now,
    }));

    const { error: impressionError } = await supabase
      .from('user_impressions')
      .upsert(impressionRows, {
        onConflict: 'user_id,paper_id,shown_date',
        ignoreDuplicates: false,
      });

    if (impressionError) {
      console.error('Error batch tracking impressions:', impressionError);
      return NextResponse.json(
        { error: 'Failed to track impressions' },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true, count: items.length });
  } catch (error) {
    console.error('Error in impressions endpoint:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
