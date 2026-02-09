import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'edge';

const OPENALEX_EMAIL = process.env.OPENALEX_EMAIL || 'noreply@paperswipe.co';

type EntityType = 'author' | 'topic' | 'source' | 'institution';

const ENTITY_ENDPOINTS: Record<EntityType, string> = {
  author: 'authors',
  topic: 'topics', // Note: OpenAlex uses 'topics' for newer taxonomy, 'concepts' for older
  source: 'sources',
  institution: 'institutions',
};

/**
 * GET /api/entities/[type]/[id]
 *
 * Fetches entity metadata from OpenAlex including works_count.
 * Supports: author, topic, source, institution
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ type: string; id: string }> }
) {
  try {
    const { type, id } = await params;

    // Validate entity type
    if (!Object.keys(ENTITY_ENDPOINTS).includes(type)) {
      return NextResponse.json(
        { error: `Invalid entity type: ${type}. Valid types: author, topic, source, institution` },
        { status: 400 }
      );
    }

    const entityType = type as EntityType;
    const endpoint = ENTITY_ENDPOINTS[entityType];

    // Handle topic -> concept mapping if ID starts with 'C'
    let actualEndpoint = endpoint;
    const actualId = id;
    if (entityType === 'topic' && id.startsWith('C')) {
      // This is a Concept ID, use concepts endpoint
      actualEndpoint = 'concepts';
    }

    // Fetch from OpenAlex
    const url = `https://api.openalex.org/${actualEndpoint}/${actualId}?mailto=${OPENALEX_EMAIL}`;
    console.log(`[Entities API] Fetching: ${url}`);

    const response = await fetch(url);

    if (!response.ok) {
      if (response.status === 404) {
        return NextResponse.json(
          { error: `${entityType} not found: ${id}` },
          { status: 404 }
        );
      }
      throw new Error(`OpenAlex API error: ${response.status}`);
    }

    const data = await response.json();

    // Extract relevant fields based on entity type
    const result = {
      id: data.id,
      displayName: data.display_name,
      worksCount: data.works_count,
      citedByCount: data.cited_by_count,
      type: entityType,
    };

    // Add type-specific fields
    if (entityType === 'author') {
      Object.assign(result, {
        lastKnownInstitution: data.last_known_institution?.display_name,
        lastKnownInstitutionCountry: data.last_known_institution?.country_code,
        orcid: data.orcid,
        hIndex: data.summary_stats?.h_index,
        i10Index: data.summary_stats?.i10_index,
        meanCitedness: data.summary_stats?.['2yr_mean_citedness'],
        topics: data.topics?.slice(0, 5).map((t: any) => ({
          id: t.id,
          displayName: t.display_name,
        })),
        affiliations: data.affiliations?.map((a: any) => ({
          institution: a.institution?.display_name,
          country: a.institution?.country_code,
          years: a.years,
        })).filter((a: any) => a.institution),
      });
    } else if (entityType === 'institution') {
      Object.assign(result, {
        country: data.geo?.country,
        city: data.geo?.city,
      });
    } else if (entityType === 'source') {
      Object.assign(result, {
        type: data.type,
        isOa: data.is_oa,
        homepageUrl: data.homepage_url,
      });
    }

    return NextResponse.json(result, {
      headers: {
        'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
      },
    });

  } catch (error) {
    console.error('[Entities API] Error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch entity data' },
      { status: 500 }
    );
  }
}
