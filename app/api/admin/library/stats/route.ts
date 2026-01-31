import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin';
import { createServiceClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

export async function GET() {
  try {
    await requireAdmin();
    const supabase = await createServiceClient();

    const [worksRes, pdfsRes, embeddingsRes, referencesRes, recentRes] = await Promise.all([
      supabase.from('works').select('*', { count: 'exact', head: true }),
      supabase.from('work_pdfs').select('*', { count: 'exact', head: true }),
      supabase.from('work_embeddings').select('*', { count: 'exact', head: true }),
      supabase.from('work_references').select('citing_work_id', { count: 'exact', head: true }),
      supabase
        .from('works')
        .select('*', { count: 'exact', head: true })
        .gte('created_at', new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()),
    ]);

    return NextResponse.json({
      totalWorks: worksRes.count ?? 0,
      totalPdfs: pdfsRes.count ?? 0,
      totalWithEmbeddings: embeddingsRes.count ?? 0,
      totalReferences: referencesRes.count ?? 0,
      recentWorksLast7Days: recentRes.count ?? 0,
    });
  } catch (error) {
    console.error('Error fetching library stats:', error);
    return NextResponse.json(
      { error: 'Failed to fetch stats' },
      { status: 500 }
    );
  }
}
