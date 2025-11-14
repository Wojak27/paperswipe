import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { extractCitations, storeCitations } from '@/lib/citation-extractor';

export const runtime = 'edge';
export const maxDuration = 60; // 60 seconds for citation extraction

export async function POST(
  request: NextRequest,
  { params }: { params: { paperId: string } }
) {
  try {
    const paperId = params.paperId;

    // Get authenticated user
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Get paper details
    const { data: paper, error: paperError } = await supabase
      .from('papers')
      .select('id, title, abstract, citations_extracted_at')
      .eq('id', paperId)
      .single();

    if (paperError || !paper) {
      return NextResponse.json(
        { error: 'Paper not found' },
        { status: 404 }
      );
    }

    // Check if already extracted recently (within last 7 days)
    if (paper.citations_extracted_at) {
      const extractedDate = new Date(paper.citations_extracted_at);
      const daysSinceExtraction = (Date.now() - extractedDate.getTime()) / (1000 * 60 * 60 * 24);

      if (daysSinceExtraction < 7) {
        return NextResponse.json({
          message: 'Citations already extracted recently',
          extractedAt: paper.citations_extracted_at,
        });
      }
    }

    // Extract citations
    console.log(`[Extract Citations API] Extracting citations for paper ${paperId}`);
    const citations = await extractCitations(paper.title, paper.abstract);

    // Store citations
    await storeCitations(paperId, citations, supabase);

    return NextResponse.json({
      success: true,
      paperId,
      citationsCount: citations.length,
      citations,
    });
  } catch (error) {
    console.error('[Extract Citations API] Error:', error);
    return NextResponse.json(
      { error: 'Failed to extract citations' },
      { status: 500 }
    );
  }
}
