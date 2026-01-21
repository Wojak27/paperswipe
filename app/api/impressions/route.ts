import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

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
    const { paperId, paper } = body;

    if (!paperId) {
      return NextResponse.json(
        { error: 'Missing paperId' },
        { status: 400 }
      );
    }

    // First, ensure the work exists in the database if paper object provided
    if (paper) {
      // Extract short ID from full OpenAlex URL if needed
      const shortId = paper.id.replace(/^https:\/\/openalex\.org\//, '');

      const { error: workError } = await supabase
        .from('works')
        .upsert({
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
    }

    // Track the impression
    const today = new Date().toISOString().split('T')[0];
    const { error: impressionError } = await supabase
      .from('user_impressions')
      .upsert({
        user_id: user.id,
        paper_id: paperId,
        shown_date: today,
        shown_at: new Date().toISOString(),
      }, {
        onConflict: 'user_id,paper_id,shown_date',
        ignoreDuplicates: false, // Update shown_at if already exists
      });

    if (impressionError) {
      console.error('Error tracking impression:', impressionError);
      return NextResponse.json(
        { error: 'Failed to track impression' },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error in impressions endpoint:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
