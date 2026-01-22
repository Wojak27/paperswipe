import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import * as openalex from '@/lib/openalex';
import { extractCategories } from '@/lib/openalex';

export const runtime = 'nodejs';

type TraversalMode = 'related' | 'references';

/**
 * GET /api/decks/[id]/traverse
 *
 * Traverses papers related to or referenced by papers the user has swiped right on in this deck.
 * Strategy: Aggregate ALL swiped-right papers, get their related/referenced papers, merge and dedupe.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: deckId } = await params;
    const searchParams = request.nextUrl.searchParams;
    const mode = (searchParams.get('mode') as TraversalMode) || 'related';
    const page = parseInt(searchParams.get('page') || '1', 10);
    const limit = parseInt(searchParams.get('limit') || '20', 10);

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // 1. Get all papers user has swiped right on (hot or bookmark) for this deck
    // Note: We need to track which deck a paper was swiped in - but current work_interactions
    // doesn't have deck_id. For now, we'll use ALL swiped-right papers.
    // TODO: Add deck_id to work_interactions for per-deck traversal
    const { data: interactions, error: interactionsError } = await supabase
      .from('work_interactions')
      .select('work_id')
      .eq('user_id', user.id)
      .in('action', ['hot', 'bookmark']);

    if (interactionsError) {
      console.error('[Traverse] Error fetching interactions:', interactionsError);
      return NextResponse.json({ error: 'Failed to fetch interactions' }, { status: 500 });
    }

    const swipedRightIds = interactions?.map(i => i.work_id) || [];
    console.log(`[Traverse] Found ${swipedRightIds.length} swiped-right papers for user`);

    if (swipedRightIds.length === 0) {
      return NextResponse.json({
        papers: [],
        message: 'No swiped-right papers to traverse from',
        nextPage: null,
      });
    }

    // 2. Get related/referenced paper IDs from database tables
    let targetPaperIds: string[] = [];

    if (mode === 'related') {
      // Get related papers from work_related table
      const { data: relatedData, error: relatedError } = await supabase
        .from('work_related')
        .select('related_work_id')
        .in('work_id', swipedRightIds);

      if (relatedError) {
        console.error('[Traverse] Error fetching related papers:', relatedError);
      } else {
        targetPaperIds = relatedData?.map(r => r.related_work_id) || [];
      }
    } else {
      // Get referenced papers from work_references table
      const { data: referencesData, error: referencesError } = await supabase
        .from('work_references')
        .select('referenced_work_id')
        .in('citing_work_id', swipedRightIds);

      if (referencesError) {
        console.error('[Traverse] Error fetching references:', referencesError);
      } else {
        targetPaperIds = referencesData?.map(r => r.referenced_work_id) || [];
      }
    }

    // 3. Deduplicate and exclude already-seen papers
    const uniqueIds = [...new Set(targetPaperIds)];
    const excludeIds = new Set(swipedRightIds);

    // Also get all papers user has interacted with (to exclude completely)
    const { data: allInteractions } = await supabase
      .from('work_interactions')
      .select('work_id')
      .eq('user_id', user.id);

    const allInteractedIds = new Set(allInteractions?.map(i => i.work_id) || []);

    const filteredIds = uniqueIds.filter(id => !excludeIds.has(id) && !allInteractedIds.has(id));
    console.log(`[Traverse] Found ${filteredIds.length} unique target papers (after deduplication)`);

    if (filteredIds.length === 0) {
      return NextResponse.json({
        papers: [],
        message: 'No new papers found from traversal',
        nextPage: null,
      });
    }

    // 4. Paginate the results
    const startIdx = (page - 1) * limit;
    const endIdx = startIdx + limit;
    const pageIds = filteredIds.slice(startIdx, endIdx);

    if (pageIds.length === 0) {
      return NextResponse.json({
        papers: [],
        message: 'No more papers',
        nextPage: null,
      });
    }

    // 5. Fetch papers from OpenAlex
    const papers = await openalex.fetchByIds(pageIds);

    // 6. Format papers for frontend
    const formattedPapers = papers.map(p => {
      let abstract = '';
      if (p.abstract_inverted_index) {
        const words = new Array(Math.max(...Object.values(p.abstract_inverted_index).flat()) + 1);
        Object.entries(p.abstract_inverted_index).forEach(([word, positions]) => {
          positions.forEach(pos => words[pos] = word);
        });
        abstract = words.join(' ');
      }

      return {
        ...p,
        abstract: abstract || '',
        categories: extractCategories(p),
        authorships: p.authorships || [],
      };
    });

    return NextResponse.json({
      papers: formattedPapers,
      totalCandidates: filteredIds.length,
      nextPage: endIdx < filteredIds.length ? page + 1 : null,
    });

  } catch (error) {
    console.error('[Traverse] Error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
