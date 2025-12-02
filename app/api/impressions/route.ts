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

    // First, ensure the paper exists in the database if paper object provided
    if (paper) {
      const { error: paperError } = await supabase
        .from('papers')
        .upsert({
          id: paper.id,
          version: paper.version || 1,
          title: paper.title,
          abstract: paper.abstract,
          authors: paper.authors,
          categories: paper.categories,
          published_at: paper.published_at,
          pdf_url: paper.pdf_url,
          abs_url: paper.abs_url,
          code_url: paper.code_url || null,
          preview_url: paper.preview_url || null,
        }, {
          onConflict: 'id',
          ignoreDuplicates: true,
        });

      if (paperError) {
        console.error('Error upserting paper:', paperError);
        // Continue anyway - paper might already exist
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
