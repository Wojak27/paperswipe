import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin';
import { createServiceClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try {
    await requireAdmin();
    const supabase = await createServiceClient();

    const { searchParams } = new URL(request.url);
    const offset = parseInt(searchParams.get('offset') || '0', 10);
    const limit = parseInt(searchParams.get('limit') || '50', 10);

    // Fetch work_pdfs joined with works for title and pdf_files for size
    const { data: pdfs, error } = await supabase
      .from('work_pdfs')
      .select(`
        work_id,
        pdf_hash,
        uploaded_by,
        is_primary,
        created_at,
        works!inner(title),
        pdf_files!inner(file_size, original_size)
      `)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      console.error('Error fetching PDFs:', error);
      return NextResponse.json({ error: 'Failed to fetch PDFs' }, { status: 500 });
    }

    const result = (pdfs || []).map((p: any) => ({
      work_id: p.work_id,
      title: p.works?.title || 'Unknown',
      pdf_hash: p.pdf_hash,
      file_size: p.pdf_files?.file_size || 0,
      original_size: p.pdf_files?.original_size || 0,
      uploaded_by: p.uploaded_by,
      is_primary: p.is_primary,
      created_at: p.created_at,
    }));

    return NextResponse.json(result);
  } catch (error) {
    console.error('Error fetching PDFs:', error);
    return NextResponse.json(
      { error: 'Failed to fetch PDFs' },
      { status: 500 }
    );
  }
}
