import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'edge';

interface ApprovedSource {
  id: string;
  pdf_url: string;
  source_name: string | null;
  approved_at: string;
}

/**
 * GET: Fetch approved PDF sources for a work
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ workId: string }> }
) {
  try {
    const { workId } = await params;
    const supabase = await createClient();

    // Extract short ID if full URL provided
    const shortId = workId.replace(/^https:\/\/openalex\.org\//, '');

    const { data: sources, error } = await supabase
      .from('approved_pdf_sources')
      .select('id, pdf_url, source_name, approved_at')
      .eq('work_id', shortId)
      .order('approved_at', { ascending: false });

    if (error) {
      console.error('Error fetching approved sources:', error);
      return NextResponse.json({ sources: [] });
    }

    return NextResponse.json({ sources: sources || [] });
  } catch (error) {
    console.error('Error in /api/works/[workId]/approved-sources GET:', error);
    return NextResponse.json({ sources: [] });
  }
}

/**
 * POST: Approve a PDF source for a work
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ workId: string }> }
) {
  try {
    const { workId } = await params;
    const supabase = await createClient();

    // Check authentication
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    // Extract short ID if full URL provided
    const shortId = workId.replace(/^https:\/\/openalex\.org\//, '');

    const body = await request.json();
    const { pdf_url, source_name } = body;

    if (!pdf_url) {
      return NextResponse.json(
        { error: 'pdf_url is required' },
        { status: 400 }
      );
    }

    // Insert the approved source (upsert to handle duplicates)
    const { data, error } = await supabase
      .from('approved_pdf_sources')
      .upsert({
        work_id: shortId,
        pdf_url,
        source_name: source_name || null,
        approved_by: user.id,
        approved_at: new Date().toISOString(),
      }, {
        onConflict: 'work_id,pdf_url',
      })
      .select()
      .single();

    if (error) {
      console.error('Error approving source:', error);
      return NextResponse.json(
        { error: 'Failed to approve source' },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true, source: data });
  } catch (error) {
    console.error('Error in /api/works/[workId]/approved-sources POST:', error);
    return NextResponse.json(
      { error: 'Internal error' },
      { status: 500 }
    );
  }
}
