import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { extractCitationsWithFallback, storeCitations } from '@/lib/citation-extractor';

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

    // The paper ID is the arXiv ID in this schema
    const arxivId = paperId;

    // Extract citations using Semantic Scholar first, then LLM fallback
    console.log(`[Extract Citations API] Extracting citations for paper ${paperId}`);
    const result = await extractCitationsWithFallback(
      paperId,
      paper.title,
      paper.abstract,
      arxivId
    );

    // Store citations with source
    await storeCitations(paperId, result.citations, result.source, supabase);

    return NextResponse.json({
      success: true,
      paperId,
      citationsCount: result.citations.length,
      citations: result.citations,
      source: result.source,
    });
  } catch (error) {
    console.error('[Extract Citations API] Error:', error);
    return NextResponse.json(
      { error: 'Failed to extract citations' },
      { status: 500 }
    );
  }
}
