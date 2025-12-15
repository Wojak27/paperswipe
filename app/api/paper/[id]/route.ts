import { NextRequest, NextResponse } from 'next/server';
import { fetchById } from '@/lib/papers';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'edge';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createClient();

    // Try DB first
    const { data: dbPaper } = await supabase
      .from('papers')
      .select('*')
      .eq('id', id)
      .single();

    if (dbPaper) {
      return NextResponse.json({
        id: dbPaper.id,
        version: dbPaper.version,
        title: dbPaper.title,
        abstract: dbPaper.abstract,
        authors: dbPaper.authors,
        categories: dbPaper.categories,
        published_at: dbPaper.published_at,
        pdf_url: dbPaper.pdf_url,
        abs_url: dbPaper.abs_url,
        code_url: dbPaper.code_url,
        preview_url: dbPaper.preview_url,
        cited_by_count: dbPaper.citation_count,
        source: dbPaper.source || 'arxiv',
        venue: dbPaper.venue,
      }, {
        headers: {
          'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
        },
      });
    }

    // Fetch from arXiv
    const paper = await fetchById(id);
    if (!paper) {
      return NextResponse.json(
        { error: 'Paper not found' },
        { status: 404 }
      );
    }

    // Upsert to DB (fire and forget for edge runtime)
    void supabase
      .from('papers')
      .upsert({
        id: paper.id,
        version: paper.version,
        title: paper.title,
        abstract: paper.abstract,
        authors: paper.authors,
        categories: paper.categories,
        published_at: paper.published_at,
        pdf_url: paper.pdf_url,
        abs_url: paper.abs_url,
        code_url: paper.code_url,
        source: paper.source || 'arxiv',
        venue: paper.venue,
        citation_count: paper.cited_by_count,
      });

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
