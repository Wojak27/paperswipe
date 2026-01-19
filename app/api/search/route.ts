import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { fetchById, searchByKeyword, DBPaper } from '@/lib/papers';

export const runtime = 'nodejs';

// Search using OpenAlex API 
async function searchOpenAlex(query: string): Promise<DBPaper[]> {

  // Search by title/keywords using OpenAlex API (respects rate limits)
  try {
    const papers = await searchByKeyword(query, undefined, 20);
    return papers;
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
    const { query, maxResults = 5, sortBy = 'relevance', sources = [] } = body;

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
        .from('interactions')
        .select('paper_id')
        .eq('user_id', user.id);

      const impressionIds = impressions?.map(i => i.paper_id) || [];
      const interactionIds = interactions?.map(i => i.paper_id) || [];

      // Merge both lists - exclude papers shown today OR interacted with ever
      seenPaperIds = [...new Set([...impressionIds, ...interactionIds])];
    }

    // Fetch more papers to account for filtering
    const fetchMaxResults = maxResults + seenPaperIds.length + 5;

    let papers: DBPaper[] = [];

    // DATABASE-FIRST APPROACH: Try to search database before hitting arXiv API
    // This dramatically reduces API calls and improves response time
    // BUT: If sorting by citations (relevance) OR filtering by source, we must skip DB to get global results
    // OpenAlex is the source of truth for citations and multi-source filtering
    const shouldCheckDb = sortBy === 'date' && (!sources || sources.length === 0);

    // Parse filters from request body
    const { filters } = body; // { authors: string[], topics: string[], keywords: string[] }

    // Use different search methods based on sortBy parameter
    // Map 'relevance' (from frontend 'relevant' mode) to 'citations' for actual citation count sorting
    // arxivSortBy matches the expected type for searchByKeyword and advancedSearch logic
    const arxivSortBy = sortBy === 'date' ? 'submittedDate' : 'citations';

    // If we have specific filters, use advanced OpenAlex search immediately
    if (filters && (filters.authors?.length || filters.topics?.length)) {
      console.log('[Search] Using structured filters:', filters);
      const { advancedSearch } = await import('@/lib/openalex');

      // Build OpenAlex params
      const oaParams: any = {
        maxResults: fetchMaxResults,
        sortBy: arxivSortBy === 'submittedDate' ? 'publication_date' : 'relevance',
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
      papers = oaPapers.map(require('@/lib/papers').convertOpenAlexToPaper);
    } else if (shouldCheckDb) {
      try {
        // Determine sort column for database query
        // If sortBy is 'relevance' (Citations mode), sort by citation_count
        const dbSortColumn = sortBy === 'date' ? 'published_at' : 'citation_count';

        const { data: dbPapers, error: dbError } = await supabase
          .from('papers')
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
      console.log(`[Search] Fetching from arXiv API (DB skipped or empty)`);

      // Special handling for prefixed queries (often coming from DeckSmartLoader which sends single strings)
      const prefixMatch = query.match(/^(topic|author|related_to):(.+)$/);

      if (prefixMatch) {
        const params: any = {
          maxResults: fetchMaxResults,
          sortBy: arxivSortBy === 'submittedDate' ? 'publication_date' : 'relevance',
        };

        const type = prefixMatch[1];
        const id = prefixMatch[2].trim();

        let validHelper = false;

        if (type === 'topic') {
          if (id.startsWith('T')) {
            params['topics.id'] = id;
            validHelper = true;
          } else if (id.startsWith('C') || /^\d+$/.test(id)) {
            // OpenAlex Concepts (legacy or numerical)
            // If numerical, assume Concept (OpenAlex IDs used to be just numbers or https://openalex.org/C...)
            // But safer to assume C prefix if passing through system.
            // If purely numeric, might be old ID -> treat as Concept ID (C...)
            const cid = id.startsWith('C') ? id : `C${id}`;
            params['concepts.id'] = cid;
            validHelper = true;
          }
        } else if (type === 'author') {
          params['authorships.author.id'] = id;
          validHelper = true;
        } else if (type === 'related_to') {
          params['related_to'] = id;
          validHelper = true;
        }

        if (validHelper) {
          console.log('[Search] Parsed prefixed query:', { type, id });
          const { advancedSearch } = await import('@/lib/openalex');
          const oaPapers = await advancedSearch(params);
          papers = oaPapers.map(require('@/lib/papers').convertOpenAlexToPaper);
        }
      }

      // If still no papers (or not a prefixed query), fall back to standard search
      if (papers.length === 0) {
        // Parse the query to extract categories if it's a category-based search
        const categoryMatch = query.match(/^cat:(.+)$/);
        if (categoryMatch && sortBy === 'date') {
          // For category-based searches with date sorting, use the specialized function
          const categories = categoryMatch[1].split(' OR ').map((c: string) => c.replace('cat:', '').trim());
          const { fetchRecentByCategoriesPaginated } = await import('@/lib/papers');
          papers = await fetchRecentByCategoriesPaginated(categories, fetchMaxResults, 0);
        } else {
          // For keyword queries, use searchByKeyword with appropriate sorting
          papers = await searchByKeyword(query, undefined, fetchMaxResults, 0, undefined, arxivSortBy, sources);
        }
      }
    }


    // Proactively store all papers in database for SEO (before filtering)
    if (papers && papers.length > 0) {
      try {
        // Map papers to DB schema
        const dbPapers = papers.map(p => {
          // Safe extraction of PDF URL
          const pdf_url = p.open_access?.oa_url || p.primary_location?.pdf_url || p.best_oa_location?.pdf_url || '';

          // Extract categories from topics
          const categories = p.topics?.map((t: any) => t.display_name) || [];

          return {
            id: p.id,
            version: 1, // Default version
            title: p.title,
            abstract: p.abstract || '',
            authorships: p.authorships || [],
            categories: categories, // DB expects text[]
            published_at: p.publication_date || new Date().toISOString(), // Fallback to now if missing? Or null if we relax constraint
            pdf_url: pdf_url,
            abs_url: p.id, // Use ID as generic abs url
            openalex_data: p, // Store full object
            // Other fields can be defaults or nulls as permitted by schema
          };
        });

        await supabase.from('papers').upsert(dbPapers, {
          onConflict: 'id',
          ignoreDuplicates: false // Update if exists
        });

        console.log(`[SEO] Stored ${papers.length} papers in database for indexing`);
      } catch (storageError) {
        // Don't fail the request if storage fails, just log it
        console.error('[SEO] Failed to store papers:', storageError);
      }
    }

    // Filter out seen papers AND papers without valid abstracts
    const filteredPapers = papers.filter(p => {
      // Must have abstract with reasonable length (e.g. > 50 chars)
      const hasAbstract = p.abstract && p.abstract.trim().length > 50;
      // Must not be seen
      const notSeen = !seenPaperIds.includes(p.id);

      return hasAbstract && notSeen;
    });

    // Return the requested number of papers
    const finalPapers = filteredPapers.slice(0, maxResults);

    return NextResponse.json({
      papers: finalPapers || [],
      count: finalPapers?.length || 0
    });
  } catch (error: any) {
    console.error('Error searching papers:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to search papers' },
      { status: 500 }
    );
  }
}

// GET /api/search?q=query - Search for papers on arXiv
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

    // Search arXiv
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
