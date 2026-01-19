import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import * as openalex from '@/lib/openalex';
import { extractCategories } from '@/lib/openalex';

export const runtime = 'edge';

type FeedMode = 'new' | 'relevant' | 'smart' | 'related' | 'references';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const catsParam = searchParams.get('cats');
    const seedsParam = searchParams.get('seeds');
    const cursor = searchParams.get('cursor');
    const mode = (searchParams.get('mode') as FeedMode) || 'new'; // Default to 'new'
    const page = parseInt(cursor || '1', 10);
    const seedId = searchParams.get('seed');

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    // 1. Get user's excluded papers (swiped/interacted) to filter them out
    // Note: We perform this filter in-memory after fetching from OpenAlex
    let excludedPaperIds = new Set<string>();
    if (user) {
      const { data: interactions } = await supabase
        .from('interactions')
        .select('paper_id')
        .eq('user_id', user.id);

      if (interactions) {
        interactions.forEach(i => excludedPaperIds.add(i.paper_id));
      }
    }

    let papers: openalex.OpenAlexPaper[] = [];

    // 2. Fetch papers based on mode
    if (mode === 'related' || mode === 'references') {
      if (!seedId) {
        return NextResponse.json({ error: 'Seed paper ID required for this mode' }, { status: 400 });
      }

      // Fetch seed paper first to get related/referenced IDs
      const seedPaper = await openalex.fetchById(seedId);
      if (!seedPaper) {
        return NextResponse.json({ error: 'Seed paper not found' }, { status: 404 });
      }

      let targetIds: string[] = [];
      if (mode === 'related') {
        targetIds = seedPaper.related_works || [];
      } else {
        targetIds = seedPaper.referenced_works || [];
      }

      // Filter passed seeds against excluded IDs *before* fetching to save bandwidth?
      // OpenAlex batch fetch is limited, so we paginate the IDs manually
      const filteredTargetIds = targetIds.filter(id => !excludedPaperIds.has(id));

      // Calculate pagination for the list of IDs
      const pageSize = 20;
      const start = (page - 1) * pageSize;
      const end = start + pageSize;
      const pageIds = filteredTargetIds.slice(start, end);

      if (pageIds.length > 0) {
        papers = await openalex.fetchByIds(pageIds);
      }

    } else if (mode === 'relevant') {
      // "Citations" mode -> Sort by cited_by_count
      // Advanced search with default "General" topic (Machine Learning/AI if no cats)
      // or just general high impact papers

      // If categories provided, use them as keywords/filters? 
      // For now, let's fetch high-impact recent AI papers
      papers = await openalex.advancedSearch({
        sortBy: 'cited_by_count',
        publicationYear: new Date().getFullYear(), // Start with this year? allow param?
        // Let's rely on fetchRecent behavior but sorted by citations?
        // Or just generic high citation search
        maxResults: 20,
        page: page,
        // Default filter for CS/AI if no query/cats
        'topics.domain.id': '2', // Social Sciences? No. 
        // Let's use concept 'Computer Science' ID: C41008148
        'concepts.id': 'C41008148',
      });

    } else {
      // 'new' mode (Default) -> Recent papers
      // If categories are present, we could try to map them or filter.
      // For simplicity in this "API-First" refactor, we use fetchRecent.

      // Note: openalex.fetchRecent defaults to last 7 days.
      // We might want to allow paging back further.
      // openalex.fetchRecent doesn't accept 'page' in its current signature in lib/openalex.ts?
      // Let's check. It has (daysBack, maxResults). 
      // We should use advancedSearch to support pagination.

      papers = await openalex.advancedSearch({
        sortBy: 'publication_date',
        // Filter mainly by concept "Computer Science" to keep it relevant to current app theme
        'concepts.id': 'C41008148',
        maxResults: 20,
        page: page
      });
    }

    // 3. Post-processing
    // Filter out excluded papers (if any slipped through or if we didn't pre-filter IDs)
    papers = papers.filter(p => !excludedPaperIds.has(p.id));

    // Convert to Frontend-ready format
    // The frontend expects "DBPaper" which is compatible with OpenAlexPaper, 
    // but we need to ensure "abstract" is populated.
    // OpenAlex provides 'abstract_inverted_index'.

    const formattedPapers = papers.map(p => {
      // Reconstruct abstract from inverted index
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
        abstract: abstract || p.abstract || '', // Use reconstructed or existing
        // Ensure categories are present (some frontend components rely on it)
        categories: extractCategories(p),
        // Ensure ID is absolute URL if needed, or normalized
        id: p.id,
        authorships: p.authorships || [],
      };
    });

    // 4. Return response
    return NextResponse.json({
      items: formattedPapers,
      nextCursor: formattedPapers.length > 0 ? (page + 1).toString() : null,
      mode,
    }, {
      headers: {
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
      },
    });

  } catch (error) {
    console.error('[API] Error in /api/papers:', error);
    return NextResponse.json(
      { error: 'Failed to fetch papers' },
      { status: 500 }
    );
  }
}
