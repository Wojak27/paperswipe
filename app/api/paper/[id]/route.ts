import { NextRequest, NextResponse } from 'next/server';
import { DBPaper, fetchById, fetchByArxivId } from '@/lib/papers';
import { createClient } from '@/lib/supabase/server';
import { createClient as createServiceClient } from '@supabase/supabase-js';

export const runtime = 'nodejs';

/**
 * Extract short OpenAlex ID from full URL or return as-is if already short
 * e.g., "https://openalex.org/W2741809807" -> "W2741809807"
 */
function extractShortId(id: string): string {
  return id.replace(/^https:\/\/openalex\.org\//, '');
}

/**
 * Store a paper in the works table with normalized data
 * Uses service role client to bypass RLS (works table requires service_role for writes)
 * Also extracts authors, sources, references, and related works to junction tables
 */
async function upsertWork(paper: DBPaper) {
  const shortId = extractShortId(paper.id);

  const supabaseAdmin = createServiceClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  );

  const { error } = await supabaseAdmin.from('works').upsert({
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
  });

  if (error) {
    console.error('Error upserting work:', error);
  }

  // Extract authors, sources, references, and related works to populate junction tables
  // These functions are idempotent (use ON CONFLICT DO NOTHING)
  await supabaseAdmin.rpc('extract_work_authors', {
    p_work_id: shortId,
    p_openalex_data: paper
  });

  await supabaseAdmin.rpc('extract_work_sources', {
    p_work_id: shortId,
    p_openalex_data: paper
  });

  await supabaseAdmin.rpc('extract_work_references', {
    p_work_id: shortId,
    p_openalex_data: paper
  });

  await supabaseAdmin.rpc('extract_work_related', {
    p_work_id: shortId,
    p_openalex_data: paper
  });

  // Extract normalized entities (institutions, topics, keywords, concepts, funders)
  await supabaseAdmin.rpc('extract_work_institutions', {
    p_work_id: shortId,
    p_openalex_data: paper
  });

  await supabaseAdmin.rpc('extract_work_topics', {
    p_work_id: shortId,
    p_openalex_data: paper
  });

  await supabaseAdmin.rpc('extract_work_keywords', {
    p_work_id: shortId,
    p_openalex_data: paper
  });

  await supabaseAdmin.rpc('extract_work_concepts', {
    p_work_id: shortId,
    p_openalex_data: paper
  });

  await supabaseAdmin.rpc('extract_work_funders', {
    p_work_id: shortId,
    p_openalex_data: paper
  });
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createClient();

    // Detect ID type:
    // - OpenAlex: starts with "https://openalex.org/W" or "W" followed by digits
    // - arXiv: pattern like "2012.13391" or "1706.03762" (YYMM.NNNNN)
    const isOpenAlexId = id.startsWith('https://openalex.org/') || /^W\d+$/.test(id);
    const isArxivId = /^\d{4}\.\d{4,5}(v\d+)?$/.test(id);

    // Convert to short ID format for database lookup
    const shortId = isOpenAlexId ? extractShortId(id) : id;

    // Try works table first
    const { data: dbWork } = await supabase
      .from('works')
      .select('*')
      .eq('id', shortId)
      .single();

    if (dbWork) {
      // Return the paper with full openalex_data merged
      const openalexData = dbWork.openalex_data as Record<string, unknown> | null;
      const authorships = openalexData?.authorships as any[] | undefined;

      // If openalex_data is missing or has no authorships, refetch from OpenAlex to get complete data
      if (!openalexData || !authorships || authorships.length === 0) {
        const freshPaper = isArxivId
          ? await fetchByArxivId(id)
          : await fetchById(`https://openalex.org/${shortId}`);

        if (freshPaper && freshPaper.authorships?.length > 0) {
          // Update the database with fresh data
          await upsertWork(freshPaper);
          return NextResponse.json(freshPaper, {
            headers: {
              'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
            },
          });
        }
      }

      const enrichedPaper = {
        id: `https://openalex.org/${dbWork.id}`, // Return full URL for compatibility
        doi: dbWork.doi,
        title: dbWork.title,
        abstract: dbWork.abstract,
        publication_date: dbWork.publication_date,
        publication_year: dbWork.publication_year,
        type: dbWork.type,
        language: dbWork.language,
        cited_by_count: dbWork.cited_by_count,
        is_retracted: dbWork.is_retracted,
        is_oa: dbWork.is_oa,
        open_access: openalexData?.open_access ?? { is_oa: dbWork.is_oa, oa_status: dbWork.oa_status, oa_url: dbWork.oa_url },
        primary_location: openalexData?.primary_location ?? null,
        locations: openalexData?.locations ?? [],
        authorships: authorships ?? [],
        topics: openalexData?.topics ?? [],
        related_works: openalexData?.related_works ?? [],
        referenced_works: openalexData?.referenced_works ?? [],
        created_date: openalexData?.created_date ?? null,
        ...openalexData,
      };

      return NextResponse.json(enrichedPaper, {
        headers: {
          'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
        },
      });
    }

    // Not in DB, fetch from OpenAlex
    const paper = isArxivId
      ? await fetchByArxivId(id)
      : await fetchById(id);

    if (!paper) {
      return NextResponse.json(
        { error: 'Paper not found' },
        { status: 404 }
      );
    }

    // Store in works table (uses service role)
    await upsertWork(paper);

    return NextResponse.json(paper, {
      headers: {
        'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
      },
    });
  } catch (error) {
    console.error('Error in /api/paper/[id]:', error);
    return NextResponse.json(
      { error: 'Failed to fetch paper' },
      { status: 500 }
    );
  }
}
