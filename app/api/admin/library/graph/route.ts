import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin';
import { createServiceClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface GraphNode {
  id: string;
  name: string;
  val: number;
  color: string;
  citationCount?: number;
  publishedAt?: string;
}

interface GraphLink {
  source: string;
  target: string;
  value: number;
  similarity?: number;
}

export async function GET(request: NextRequest) {
  try {
    await requireAdmin();
    const supabase = await createServiceClient();

    const { searchParams } = new URL(request.url);
    const mode = searchParams.get('mode') || 'citations';
    const limit = Math.min(parseInt(searchParams.get('limit') || '200', 10), 500);
    const threshold = parseFloat(searchParams.get('threshold') || '0.82');

    if (mode === 'similarity') {
      return await buildSimilarityGraph(supabase, limit, threshold);
    }

    return await buildCitationGraph(supabase, limit);
  } catch (error) {
    console.error('Error building graph:', error);
    return NextResponse.json(
      { error: 'Failed to build graph' },
      { status: 500 }
    );
  }
}

async function buildCitationGraph(supabase: any, limit: number) {
  // Fetch most recent works
  const { data: works, error: worksError } = await supabase
    .from('works')
    .select('id, title, publication_date, cited_by_count')
    .order('publication_date', { ascending: false, nullsFirst: false })
    .limit(limit);

  if (worksError) throw worksError;
  if (!works || works.length === 0) {
    return NextResponse.json({ nodes: [], links: [] });
  }

  const workIds = works.map((w: any) => w.id);
  const workIdSet = new Set(workIds);

  // Fetch citation links within this set
  const { data: refs, error: refsError } = await supabase
    .from('work_references')
    .select('citing_work_id, referenced_work_id')
    .in('citing_work_id', workIds)
    .in('referenced_work_id', workIds);

  if (refsError) throw refsError;

  // Count internal citations per work
  const internalCitations: Record<string, number> = {};
  const links: GraphLink[] = [];

  for (const ref of refs || []) {
    if (workIdSet.has(ref.citing_work_id) && workIdSet.has(ref.referenced_work_id)) {
      links.push({
        source: ref.citing_work_id,
        target: ref.referenced_work_id,
        value: 1,
      });
      internalCitations[ref.referenced_work_id] = (internalCitations[ref.referenced_work_id] || 0) + 1;
    }
  }

  const nodes: GraphNode[] = works.map((w: any) => {
    const internalCount = internalCitations[w.id] || 0;
    const totalCitations = w.cited_by_count || 0;
    // Size: base 6 + log bonus from total citations
    const val = 6 + (totalCitations > 0 ? Math.log(totalCitations + 1) / Math.log(3) : 0);

    return {
      id: w.id,
      name: w.title ? (w.title.length > 60 ? w.title.slice(0, 57) + '...' : w.title) : w.id,
      val: Math.min(val, 20),
      color: internalCount > 0 ? '#3b82f6' : '#60a5fa',
      citationCount: totalCitations,
      publishedAt: w.publication_date,
    };
  });

  return NextResponse.json({ nodes, links });
}

async function buildSimilarityGraph(supabase: any, limit: number, threshold: number) {
  // Fetch most recent works that have embeddings
  const { data: works, error: worksError } = await supabase
    .from('works')
    .select('id, title, publication_date, cited_by_count, work_embeddings!inner(work_id)')
    .order('publication_date', { ascending: false, nullsFirst: false })
    .limit(limit);

  if (worksError) {
    // work_embeddings table might not exist yet or be empty
    console.error('Error fetching works with embeddings:', worksError);
    return NextResponse.json({ nodes: [], links: [], message: 'No embeddings available' });
  }

  if (!works || works.length === 0) {
    return NextResponse.json({ nodes: [], links: [], message: 'No embeddings available' });
  }

  const workIds = works.map((w: any) => w.id);

  // Compute pairwise similarities server-side via RPC
  const { data: pairs, error: pairsError } = await supabase
    .rpc('get_similar_work_pairs', {
      p_work_ids: workIds,
      p_min_similarity: threshold,
      p_max_pairs: 500,
    });

  if (pairsError) {
    console.error('Error computing similarities:', pairsError);
    return NextResponse.json({ nodes: [], links: [], message: 'Failed to compute similarities' });
  }

  const links: GraphLink[] = (pairs || []).map((p: any) => ({
    source: p.work_id_a,
    target: p.work_id_b,
    value: p.similarity,
    similarity: p.similarity,
  }));

  const nodes: GraphNode[] = works.map((w: any) => {
    const totalCitations = w.cited_by_count || 0;
    const val = 6 + (totalCitations > 0 ? Math.log(totalCitations + 1) / Math.log(3) : 0);

    return {
      id: w.id,
      name: w.title ? (w.title.length > 60 ? w.title.slice(0, 57) + '...' : w.title) : w.id,
      val: Math.min(val, 20),
      color: '#8b5cf6',
      citationCount: totalCitations,
      publishedAt: w.publication_date,
    };
  });

  return NextResponse.json({ nodes, links });
}
