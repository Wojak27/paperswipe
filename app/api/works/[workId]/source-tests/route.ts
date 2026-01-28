import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'edge';

/**
 * POST: Log a PDF source test result
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ workId: string }> }
) {
  try {
    const { workId } = await params;
    const supabase = await createClient();

    // Check authentication (optional - allow anonymous logging for better data)
    const { data: { user } } = await supabase.auth.getUser();

    // Extract short ID if full URL provided
    const shortId = workId.replace(/^https:\/\/openalex\.org\//, '');

    const body = await request.json();
    const { pdf_url, source_name, success, error_message } = body;

    if (!pdf_url || typeof success !== 'boolean') {
      return NextResponse.json(
        { error: 'pdf_url and success (boolean) are required' },
        { status: 400 }
      );
    }

    // Insert the test log
    const { data, error } = await supabase
      .from('source_test_logs')
      .insert({
        work_id: shortId,
        pdf_url,
        source_name: source_name || null,
        tested_by: user?.id || null,
        success,
        error_message: error_message || null,
      })
      .select()
      .single();

    if (error) {
      console.error('Error logging source test:', error);
      // Don't fail the request - logging is non-critical
      return NextResponse.json({ success: true, logged: false });
    }

    return NextResponse.json({ success: true, logged: true, log: data });
  } catch (error) {
    console.error('Error in /api/works/[workId]/source-tests POST:', error);
    // Don't fail the request - logging is non-critical
    return NextResponse.json({ success: true, logged: false });
  }
}

/**
 * GET: Get test statistics for sources of a work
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

    // Get aggregated stats per URL
    const { data, error } = await supabase
      .from('source_test_logs')
      .select('pdf_url, success')
      .eq('work_id', shortId);

    if (error) {
      console.error('Error fetching source tests:', error);
      return NextResponse.json({ stats: {} });
    }

    // Aggregate by URL
    const stats: Record<string, { success: number; fail: number }> = {};
    for (const log of data || []) {
      if (!stats[log.pdf_url]) {
        stats[log.pdf_url] = { success: 0, fail: 0 };
      }
      if (log.success) {
        stats[log.pdf_url].success++;
      } else {
        stats[log.pdf_url].fail++;
      }
    }

    return NextResponse.json({ stats });
  } catch (error) {
    console.error('Error in /api/works/[workId]/source-tests GET:', error);
    return NextResponse.json({ stats: {} });
  }
}
