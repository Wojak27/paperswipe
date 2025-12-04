import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { fetchById, ArxivPaper, searchByKeyword } from '@/lib/arxiv';

export const runtime = 'nodejs';

// Search arXiv API by title or ID
async function searchArxiv(query: string): Promise<ArxivPaper[]> {
  // Check if query looks like an arXiv ID (e.g., 2301.12345 or 2301.12345v1)
  const arxivIdPattern = /^\d{4}\.\d{4,5}(v\d+)?$/;

  if (arxivIdPattern.test(query.trim())) {
    // Search by ID
    const paper = await fetchById(query.trim());
    return paper ? [paper] : [];
  }

  // Search by title/keywords using arXiv API
  const searchQuery = `search_query=all:${encodeURIComponent(query)}&sortBy=relevance&max_results=20`;
  const url = `https://export.arxiv.org/api/query?${searchQuery}`;

  try {
    const response = await fetch(url, {
      next: { revalidate: 60 }, // Cache for 1 minute
    });

    if (!response.ok) {
      throw new Error(`arXiv API error: ${response.status}`);
    }

    const xmlText = await response.text();
    return parseArxivXML(xmlText);
  } catch (error) {
    console.error('Error searching arXiv:', error);
    return [];
  }
}

// Parse arXiv API XML response
function parseArxivXML(xmlText: string): ArxivPaper[] {
  const papers: ArxivPaper[] = [];
  const entryMatches = xmlText.matchAll(/<entry>([\s\S]*?)<\/entry>/g);

  for (const match of entryMatches) {
    const entryXML = match[1];

    try {
      const idMatch = entryXML.match(/<id>http:\/\/arxiv\.org\/abs\/([0-9.]+)(v(\d+))?<\/id>/);
      if (!idMatch) continue;

      const baseId = idMatch[1];
      const version = idMatch[3] ? parseInt(idMatch[3], 10) : 1;

      const titleMatch = entryXML.match(/<title>([\s\S]*?)<\/title>/);
      const title = titleMatch ? cleanText(titleMatch[1]) : '';

      const summaryMatch = entryXML.match(/<summary>([\s\S]*?)<\/summary>/);
      const abstract = summaryMatch ? cleanText(summaryMatch[1]) : '';

      const authorMatches = entryXML.matchAll(/<author>[\s\S]*?<name>(.*?)<\/name>[\s\S]*?<\/author>/g);
      const authors = Array.from(authorMatches, m => cleanText(m[1]));

      const categoryMatches = entryXML.matchAll(/<category term="(.*?)"\/>/g);
      const categories = Array.from(categoryMatches, m => m[1]);

      const publishedMatch = entryXML.match(/<published>(.*?)<\/published>/);
      const published_at = publishedMatch ? publishedMatch[1] : new Date().toISOString();

      papers.push({
        id: baseId,
        version,
        title,
        abstract,
        authors,
        categories,
        published_at,
        pdf_url: `https://export.arxiv.org/pdf/${baseId}.pdf`,
        abs_url: `https://arxiv.org/abs/${baseId}`,
      });
    } catch (error) {
      console.error('Error parsing entry:', error);
      continue;
    }
  }

  return papers;
}

function cleanText(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

// POST /api/search - Fast search for streaming deck loader (now with auth)
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    const body = await request.json();
    const { query, maxResults = 5, sortBy = 'relevance' } = body;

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

    let papers = [];

    // DATABASE-FIRST APPROACH: Try to search database before hitting arXiv API
    // This dramatically reduces API calls and improves response time
    try {
      const { data: dbPapers, error: dbError } = await supabase
        .from('papers')
        .select('*')
        .or(`title.ilike.%${query}%,abstract.ilike.%${query}%`)
        .order('published_at', { ascending: false })
        .limit(fetchMaxResults);

      if (!dbError && dbPapers && dbPapers.length >= maxResults) {
        // Found sufficient results in database - use these
        console.log(`[Search] Found ${dbPapers.length} papers in database for query: "${query}"`);
        papers = dbPapers;
      } else {
        // Not enough results in database - supplement with arXiv API
        console.log(`[Search] Database returned ${dbPapers?.length || 0} papers, fetching from arXiv API`);

        // Use different search methods based on sortBy parameter
        const arxivSortBy = sortBy === 'date' ? 'submittedDate' : 'relevance';

        // Parse the query to extract categories if it's a category-based search
        const categoryMatch = query.match(/^cat:(.+)$/);
        if (categoryMatch && sortBy === 'date') {
          // For category-based searches with date sorting, use the specialized function
          const categories = categoryMatch[1].split(' OR ').map((c: string) => c.replace('cat:', '').trim());
          const { fetchRecentByCategoriesPaginated } = await import('@/lib/arxiv');
          papers = await fetchRecentByCategoriesPaginated(categories, fetchMaxResults, 0);
        } else {
          // For keyword queries, use searchByKeyword with appropriate sorting
          papers = await searchByKeyword(query, undefined, fetchMaxResults, 0, undefined, arxivSortBy);
        }
      }
    } catch (dbError) {
      console.error('[Search] Database search error, falling back to arXiv API:', dbError);

      // Fallback to arXiv API on database error
      const arxivSortBy = sortBy === 'date' ? 'submittedDate' : 'relevance';
      const categoryMatch = query.match(/^cat:(.+)$/);
      if (categoryMatch && sortBy === 'date') {
        const categories = categoryMatch[1].split(' OR ').map((c: string) => c.replace('cat:', '').trim());
        const { fetchRecentByCategoriesPaginated } = await import('@/lib/arxiv');
        papers = await fetchRecentByCategoriesPaginated(categories, fetchMaxResults, 0);
      } else {
        papers = await searchByKeyword(query, undefined, fetchMaxResults, 0, undefined, arxivSortBy);
      }
    }

    // Proactively store all papers in database for SEO (before filtering)
    if (papers && papers.length > 0) {
      try {
        const papersToStore = papers.map(paper => ({
          id: paper.id,
          version: paper.version || 1,
          title: paper.title,
          abstract: paper.abstract,
          authors: paper.authors,
          categories: paper.categories,
          published_at: paper.published_at,
          pdf_url: paper.pdf_url,
          abs_url: paper.abs_url,
          code_url: paper.code_url || null,
        }));

        await supabase.from('papers').upsert(papersToStore, {
          onConflict: 'id',
          ignoreDuplicates: false
        });

        console.log(`[SEO] Stored ${papersToStore.length} papers in database for indexing`);
      } catch (storageError) {
        // Don't fail the request if storage fails, just log it
        console.error('[SEO] Failed to store papers:', storageError);
      }
    }

    // Filter out seen papers
    const filteredPapers = papers.filter(p => !seenPaperIds.includes(p.id));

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
    const papers = await searchArxiv(query);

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
