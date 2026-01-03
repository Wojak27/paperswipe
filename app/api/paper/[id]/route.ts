import { NextRequest, NextResponse } from 'next/server';
import { DBPaper, fetchById } from '@/lib/papers';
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
      .single() as { data: DBPaper };

    if (dbPaper) {
      return NextResponse.json(dbPaper, {
        headers: {
          'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
        },
      });
    }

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
      .upsert(dbPaper);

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
