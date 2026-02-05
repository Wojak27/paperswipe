import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { fetchById, searchByKeyword, DBPaper } from '@/lib/papers';
import { advancedSearch, getTotalCount } from '@/lib/openalex';

export const runtime = 'nodejs';

// Search using OpenAlex API (skip abstract reconstruction for search bar)
async function searchOpenAlex(query: string): Promise<DBPaper[]> {
  try {
    const papers = await advancedSearch({
      keywords: query,
      maxResults: 20,
      sortBy: 'relevance',
    });
    // Cast directly — no abstract reconstruction needed for search results
    return papers.map(p => ({ ...p, abstract: '' }) as DBPaper);
  } catch (error) {
    console.error('Error searching with OpenAlex:', error);
    return [];
  }
}

// POST /api/search - Fast search for streaming deck loader (now with auth)
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    const body = await request.json();
    const { query, maxResults = 5, sortBy = 'relevance', sources = [], start = 0 } = body;

    if (!query || query.trim().length < 2) {
      return NextResponse.json({
        papers: [],
        message: 'Query too short'
      });
    }

    let seenPaperIds: string[] = [];
    if (user) {
      const today = new Date().toISOString().slice(0, 10); // Format: YYYY-MM-DD

      // Get today's impressions (papers shown today)
      const { data: impressions } = await supabase
        .from('user_impressions')
        .select('paper_id')
        .eq('user_id', user.id)
        .eq('shown_date', today); // shown_date is a DATE column, so use exact match

      // Get ALL interactions (papers user has swiped) - permanent exclusion
      const { data: interactions } = await supabase
        .from('work_interactions')
        .select('work_id')
        .eq('user_id', user.id);

      const impressionIds = impressions?.map(i => i.paper_id) || [];
      const interactionIds = interactions?.map(i => i.work_id) || [];

      // Merge both lists - exclude papers shown today OR interacted with ever
      seenPaperIds = [...new Set([...impressionIds, ...interactionIds])];
    }

    // Fetch more papers to account for filtering
    const fetchMaxResults = maxResults + seenPaperIds.length + 5;

    let papers: DBPaper[] = [];
    let totalCount = 0;

    // DATABASE-FIRST APPROACH: Try to search database before hitting OpenAlex API
    // This dramatically reduces API calls and improves response time
    // BUT: If sorting by citations or relevance OR filtering by source, we must skip DB to get global results
    // OpenAlex is the source of truth for citations, relevance ranking, and multi-source filtering
    const shouldCheckDb = sortBy === 'date' && (!sources || sources.length === 0);

    // Parse filters from request body
    const { filters } = body; // { authors: string[], topics: string[], keywords: string[] }

    // Map frontend sortBy to OpenAlex sort parameters:
    // 'date' → 'submittedDate' (for searchByKeyword) / 'publication_date' (for advancedSearch)
    // 'relevance' → 'relevance' (OpenAlex native relevance ranking, no explicit sort)
    // 'citations' → 'citations' (cited_by_count descending)
    const oaSortBy = sortBy === 'date' ? 'submittedDate' : sortBy === 'citations' ? 'citations' : 'relevance';

    // If we have specific filters, use advanced OpenAlex search immediately
    if (filters && (filters.authors?.length || filters.topics?.length)) {
      console.log('[Search] Using structured filters:', filters);
      const { advancedSearch } = await import('@/lib/openalex');

      // Build OpenAlex params
      const oaParams: any = {
        maxResults: fetchMaxResults,
        sortBy: oaSortBy === 'submittedDate' ? 'publication_date' : oaSortBy === 'citations' ? 'cited_by_count' : 'relevance',
      };

      if (filters.keywords?.length) {
        oaParams.keywords = filters.keywords.join(' OR ');
      }

      // Add explicit filters
      // OpenAlex advancedSearch handles arbitrary keys as filters if they match
      if (filters.authors?.length) {
        // support multiple authors? advancedSearch might expect single `author` param or we need to pass `authorships.author.id`
        // The current advancedSearch has `author` helper but it maps to display_name.search.
        // We have IDs. So we should pass generic filter.
        // Multiple authors in OpenAlex filter is usually OR-ed with pipe |
        oaParams['authorships.author.id'] = filters.authors.join('|');
      }
      if (filters.topics?.length) {
        oaParams['topics.id'] = filters.topics.join('|');
      }

      const oaPapers = await advancedSearch(oaParams);
      totalCount = getTotalCount(oaPapers);
      const { convertOpenAlexToPaper } = await import('@/lib/papers');
      papers = oaPapers.map(convertOpenAlexToPaper);
    } else if (shouldCheckDb) {
      try {
        // Determine sort column for database query
        // Only 'date' mode hits DB (shouldCheckDb guards this), so sort by published_at
        const dbSortColumn = 'published_at';

        const { data: dbPapers, error: dbError } = await supabase
          .from('works')
          .select('*')
          .or(`title.ilike.%${query}%,abstract.ilike.%${query}%`)
          .order(dbSortColumn, { ascending: false })
          .limit(fetchMaxResults);

        if (!dbError && dbPapers && dbPapers.length >= maxResults) {
          // Found sufficient results in database - use these
          console.log(`[Search] Found ${dbPapers.length} papers in database for query: "${query}"`);
          papers = dbPapers;
        }
      } catch (dbError) {
        console.error('[Search] Database search error, bypassing:', dbError);
      }
    }

    // If not found in DB or skipped DB (and no filters used), fetch from API
    if (papers.length === 0 && !filters) {
      console.log(`[Search] Fetching from OpenAlex API (DB skipped or empty)`);

      // Special handling for prefixed queries (often coming from DeckSmartLoader which sends single strings)
      // Supported prefixes: topic, author, source (journal/venue), institution, related_to, cited_by
      const prefixMatch = query.match(/^(topic|author|source|institution|related_to|cited_by):(.+)$/);

      let handledByPrefix = false;

      if (prefixMatch) {
        // OpenAlex default page size is 25 (we no longer send per_page)
        const OA_PAGE_SIZE = 25;
        const params: any = {
          maxResults: fetchMaxResults,
          page: Math.floor(start / OA_PAGE_SIZE) + 1,
          sortBy: oaSortBy === 'submittedDate' ? 'publication_date' : oaSortBy === 'citations' ? 'cited_by_count' : 'relevance',
        };

        const type = prefixMatch[1];
        const id = prefixMatch[2].trim();

        let validHelper = false;

        if (type === 'topic') {
          if (id.startsWith('T') || id.startsWith('t')) {
            params['topics.id'] = id;
            validHelper = true;
          } else if (id.startsWith('C') || id.startsWith('c') || /^\d+$/.test(id)) {
            const cid = (id.startsWith('C') || id.startsWith('c')) ? id : `C${id}`;
            params['concepts.id'] = cid;
            validHelper = true;
          }
        } else if (type === 'author') {
          params['authorships.author.id'] = id;
          validHelper = true;
        } else if (type === 'source') {
          params['primary_location.source.id'] = id;
          validHelper = true;
        } else if (type === 'institution') {
          params['authorships.institutions.id'] = id;
          validHelper = true;
        } else if (type === 'related_to') {
          params['related_to'] = id;
          validHelper = true;
        } else if (type === 'cited_by') {
          params['cited_by'] = id;
          validHelper = true;
        }

        if (validHelper) {
          handledByPrefix = true;
          console.log('[Search] Parsed prefixed query:', { type, id });
          const { advancedSearch, getTotalCount: getCount } = await import('@/lib/openalex');
          const oaPapers = await advancedSearch(params);
          totalCount = getCount(oaPapers);
          const { convertOpenAlexToPaper } = await import('@/lib/papers');
          papers = oaPapers.map(convertOpenAlexToPaper);
        }
      }

      // Only fall back to keyword search if no prefix was handled
      // (avoids treating "related_to:W123" as a keyword search term)
      if (papers.length === 0 && !handledByPrefix) {
        // Parse the query to extract categories if it's a category-based search
        const categoryMatch = query.match(/^cat:(.+)$/);
        if (categoryMatch && sortBy === 'date') {
          // For category-based searches with date sorting, use the specialized function
          const categories = categoryMatch[1].split(' OR ').map((c: string) => c.replace('cat:', '').trim());
          const { fetchRecentByCategoriesPaginated } = await import('@/lib/papers');
          papers = await fetchRecentByCategoriesPaginated(categories, fetchMaxResults, start);
        } else {
          // For keyword queries, use searchByKeyword with appropriate sorting
          papers = await searchByKeyword(query, undefined, fetchMaxResults, start, undefined, oaSortBy, sources);
          if (!totalCount) totalCount = (papers as any)._totalCount || 0;
        }
      }
    }

    // For related_to/cited_by queries, skip both the abstract and seen filters — these return
    // a small, specific set of papers (~10-25). Many lack abstracts in OpenAlex, and permanently
    // excluding seen papers makes these decks unusable after one viewing.
    const isRelationQuery = query && /^(related_to|cited_by):/.test(query.trim());

    // Filter out seen papers AND papers without valid abstracts
    const filteredPapers = isRelationQuery
      ? papers // No filtering for relation queries — return all results
      : papers.filter(p => {
          // Must not be seen
          const notSeen = !seenPaperIds.includes(p.id);
          if (!notSeen) return false;

          // Must have abstract with reasonable length (e.g. > 50 chars)
          return p.abstract && p.abstract.trim().length > 50;
        });

    // Return the requested number of papers
    const finalPapers = filteredPapers.slice(0, maxResults);

    return NextResponse.json({
      papers: finalPapers || [],
      count: finalPapers?.length || 0,
      totalCount: totalCount || 0,
      rawCount: papers.length, // pre-filter count so client knows if OpenAlex had results
    });
  } catch (error: any) {
    console.error('Error searching papers:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to search papers' },
      { status: 500 }
    );
  }
}

// GET /api/search?q=query - Search for papers via OpenAlex
export async function GET(request: NextRequest) {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const searchParams = request.nextUrl.searchParams;
    const query = searchParams.get('q');

    if (!query || query.trim().length < 2) {
      return NextResponse.json({
        papers: [],
        message: 'Query too short'
      });
    }

    // Search OpenAlex
    const papers = await searchOpenAlex(query);

    return NextResponse.json({
      papers: papers || [],
      count: papers?.length || 0
    });
  } catch (error: any) {
    console.error('Error searching papers:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to search papers' },
      { status: 500 }
    );
  }
}
