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

// POST /api/search - Fast search for streaming deck loader (no auth required for deck)
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { query, maxResults = 5, sortBy = 'relevance' } = body;

    if (!query || query.trim().length < 2) {
      return NextResponse.json({
        papers: [],
        message: 'Query too short'
      });
    }

    let papers;

    // Use different search methods based on sortBy parameter
    if (sortBy === 'date' || sortBy === 'submittedDate') {
      // For date sorting, we need to use a different approach
      // Parse the query to extract categories if it's a category-based search
      const categoryMatch = query.match(/^cat:(.+)$/);
      if (categoryMatch) {
        const categories = categoryMatch[1].split(' OR ').map((c: string) => c.replace('cat:', '').trim());
        const { fetchRecentByCategoriesPaginated } = await import('@/lib/arxiv');
        papers = await fetchRecentByCategoriesPaginated(categories, maxResults, 0);
      } else {
        // For keyword queries with date sorting, still use searchByKeyword
        // but arXiv API will handle the sorting
        papers = await searchByKeyword(query, undefined, maxResults, 0);
      }
    } else {
      // Default to relevance sorting
      papers = await searchByKeyword(query, undefined, maxResults, 0);
    }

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
