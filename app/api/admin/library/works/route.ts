import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin';
import { createServiceClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try {
    await requireAdmin();
    const supabase = await createServiceClient();

    const { searchParams } = new URL(request.url);
    const q = searchParams.get('q') || '';
    const offset = parseInt(searchParams.get('offset') || '0', 10);
    const limit = parseInt(searchParams.get('limit') || '50', 10);

    // Fetch works with optional search
    let query = supabase
      .from('works')
      .select('id, title, abstract, publication_date, cited_by_count, created_at')
      .order('publication_date', { ascending: false, nullsFirst: false })
      .range(offset, offset + limit - 1);

    if (q) {
      query = query.ilike('title', `%${q}%`);
    }

    const { data: works, error } = await query;

    if (error) {
      console.error('Error fetching works:', error);
      return NextResponse.json({ error: 'Failed to fetch works' }, { status: 500 });
    }

    // Check which works have uploaded PDFs
    const workIds = works?.map(w => w.id) || [];
    let pdfWorkIds = new Set<string>();

    if (workIds.length > 0) {
      const { data: pdfs } = await supabase
        .from('work_pdfs')
        .select('work_id')
        .in('work_id', workIds);

      pdfWorkIds = new Set(pdfs?.map(p => p.work_id) || []);
    }

    const result = (works || []).map(w => ({
      ...w,
      has_pdf: pdfWorkIds.has(w.id),
    }));

    return NextResponse.json(result);
  } catch (error) {
    console.error('Error fetching works:', error);
    return NextResponse.json(
      { error: 'Failed to fetch works' },
      { status: 500 }
    );
  }
}
