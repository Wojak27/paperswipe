/**
 * Alert Preview API
 *
 * POST /api/alerts/preview
 * Preview what papers would match an alert configuration before creating it
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import {
  searchByKeyword,
  searchByAuthor,
  fetchRecentByCategories,
} from '@/lib/papers';
import type { AlertConfig } from '../route';

interface PreviewRequest {
  alert_type: 'keyword' | 'author' | 'category' | 'related_papers';
  config: AlertConfig;
}

/**
 * POST /api/alerts/preview
 * Returns sample papers that would match the alert configuration
 */
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();

    // Get authenticated user
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Parse request
    const body: PreviewRequest = await request.json();
    const { alert_type, config } = body;

    let papers: any[] = [];
    let source = '';

    // Execute search based on alert type
    switch (alert_type) {
      case 'keyword':
        if (!config.query) {
          return NextResponse.json(
            { error: 'Query is required for keyword alerts' },
            { status: 400 }
          );
        }

        papers = await searchByKeyword(
          config.query,
          config.categories,
          10 // Limit to 10 for preview
        );
        source = 'arXiv keyword search';
        break;

      case 'author':
        if (!config.author_name) {
          return NextResponse.json(
            { error: 'Author name is required for author alerts' },
            { status: 400 }
          );
        }

        papers = await searchByAuthor(
          config.author_name,
          10 // Limit to 10 for preview
        );
        source = 'arXiv author search';
        break;

      case 'category':
        if (!config.categories || config.categories.length === 0) {
          return NextResponse.json(
            { error: 'At least one category is required' },
            { status: 400 }
          );
        }

        papers = await fetchRecentByCategories(
          config.categories,
          10 // Limit to 10 for preview
        );
        source = 'arXiv category search';
        break;

      case 'related_papers':
        if (!config.seed_paper_id) {
          return NextResponse.json(
            { error: 'Seed paper ID is required for related papers alerts' },
            { status: 400 }
          );
        }

        // Fetch related papers using the endpoint we created
        const relatedResponse = await fetch(
          `${request.nextUrl.origin}/api/papers/${config.seed_paper_id}/related?limit=10`,
          {
            headers: {
              'Cookie': request.headers.get('cookie') || '',
            },
          }
        );

        if (relatedResponse.ok) {
          const relatedData = await relatedResponse.json();
          papers = relatedData.relatedPapers || [];
          source = 'hybrid recommendation algorithm';
        } else {
          return NextResponse.json(
            { error: 'Failed to fetch related papers' },
            { status: 500 }
          );
        }
        break;

      default:
        return NextResponse.json(
          { error: 'Invalid alert type' },
          { status: 400 }
        );
    }

    // Format response
    const preview = {
      alert_type,
      config,
      sample_papers: papers.map(p => ({
        id: p.id,
        title: p.title,
        authors: p.authors,
        published_at: p.published_at || p.published,
        categories: p.categories,
      })),
      count: papers.length,
      source,
      message: papers.length > 0
        ? `Found ${papers.length} matching papers`
        : 'No papers found matching these criteria. Try adjusting your search parameters.'
    };

    return NextResponse.json(preview);

  } catch (error) {
    console.error('[Alert Preview] Error:', error);
    return NextResponse.json(
      {
        error: 'Failed to generate preview',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}
