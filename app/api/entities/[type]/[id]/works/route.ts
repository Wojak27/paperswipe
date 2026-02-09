import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'edge';

const OPENALEX_EMAIL = process.env.OPENALEX_EMAIL || 'noreply@paperswipe.co';

type EntityType = 'author' | 'topic' | 'source' | 'institution';

/**
 * GET /api/entities/[type]/[id]/works
 *
 * Fetches works (papers) associated with an entity from OpenAlex.
 * Supports: author, topic, source, institution
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ type: string; id: string }> }
) {
  try {
    const { type, id } = await params;
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '1');
    const perPage = Math.min(parseInt(searchParams.get('per_page') || '25'), 50);

    // Validate entity type
    const validTypes: EntityType[] = ['author', 'topic', 'source', 'institution'];
    if (!validTypes.includes(type as EntityType)) {
      return NextResponse.json(
        { error: `Invalid entity type: ${type}. Valid types: author, topic, source, institution` },
        { status: 400 }
      );
    }

    const entityType = type as EntityType;

    // Build the filter for OpenAlex works endpoint
    let filter: string;
    if (entityType === 'author') {
      filter = `authorships.author.id:${id}`;
    } else if (entityType === 'topic') {
      // Handle both topic (T) and concept (C) IDs
      if (id.startsWith('C')) {
        filter = `concepts.id:${id}`;
      } else {
        filter = `topics.id:${id}`;
      }
    } else if (entityType === 'source') {
      filter = `primary_location.source.id:${id}`;
    } else if (entityType === 'institution') {
      filter = `authorships.institutions.id:${id}`;
    } else {
      filter = '';
    }

    // Fetch works from OpenAlex
    const url = `https://api.openalex.org/works?filter=${encodeURIComponent(filter)}&sort=cited_by_count:desc&page=${page}&per_page=${perPage}&mailto=${OPENALEX_EMAIL}`;
    console.log(`[Entity Works API] Fetching: ${url}`);

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`OpenAlex API error: ${response.status}`);
    }

    const data = await response.json();

    // Reconstruct abstract from inverted index
    const reconstructAbstract = (invertedIndex: Record<string, number[]> | null | undefined): string => {
      if (!invertedIndex) return '';
      const words: [string, number][] = [];
      for (const [word, positions] of Object.entries(invertedIndex)) {
        for (const pos of positions) {
          words.push([word, pos]);
        }
      }
      words.sort((a, b) => a[1] - b[1]);
      return words.map(([word]) => word).join(' ');
    };

    // Transform works to a simpler format
    const works = data.results.map((work: any) => ({
      id: work.id?.replace('https://openalex.org/', '') || '',
      doi: work.doi,
      title: work.title || 'Untitled',
      abstract: work.abstract || reconstructAbstract(work.abstract_inverted_index),
      publicationDate: work.publication_date,
      publicationYear: work.publication_year,
      citedByCount: work.cited_by_count || 0,
      openAccess: work.open_access,
      primaryLocation: work.primary_location,
      authors: work.authorships?.slice(0, 5).map((a: any) => ({
        id: a.author?.id?.replace('https://openalex.org/', '') || '',
        name: a.author?.display_name || 'Unknown',
        orcid: a.author?.orcid,
        institution: a.institutions?.[0]?.display_name || null,
      })) || [],
      primaryTopic: work.primary_topic ? {
        id: work.primary_topic.id,
        displayName: work.primary_topic.display_name,
      } : null,
    }));

    return NextResponse.json({
      works,
      meta: {
        count: data.meta?.count || 0,
        page,
        perPage,
        totalPages: Math.ceil((data.meta?.count || 0) / perPage),
      },
    }, {
      headers: {
        'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
      },
    });

  } catch (error) {
    console.error('[Entity Works API] Error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch works' },
      { status: 500 }
    );
  }
}
