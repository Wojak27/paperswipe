import { NextRequest, NextResponse } from 'next/server';
import { fetchRecentByCategories } from '@/lib/arxiv';
import { rankBySeeds, deduplicatePapers } from '@/lib/recs';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'edge';

interface SeedPaperMeta {
  id: string;
  title: string;
  abstract: string;
  authors: string[];
  categories: string[];
  published_at: string;
  pdf_url: string;
  abs_url: string;
}

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const catsParam = searchParams.get('cats');
    const seedsParam = searchParams.get('seeds');
    const cursor = searchParams.get('cursor');

    const categories = catsParam ? catsParam.split(',') : [];

    // Get authenticated user to filter out their saved papers
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    let excludedPaperIds: Set<string> = new Set();

    // If user is authenticated, fetch their already-interacted papers
    if (user) {
      const { data: interactions } = await supabase
        .from('interactions')
        .select('paper_id')
        .eq('user_id', user.id)
        .in('action', ['hot', 'bookmark']);

      if (interactions && interactions.length > 0) {
        excludedPaperIds = new Set(interactions.map(i => i.paper_id));
      }
    }

    // Decode seeds if provided
    let seedIds: string[] = [];
    if (seedsParam) {
      try {
        const decoded = Buffer.from(seedsParam, 'base64url').toString('utf-8');
        seedIds = JSON.parse(decoded);
      } catch (e) {
        console.error('Error decoding seeds:', e);
      }
    }

    // If seeds provided, fetch them and rank by similarity
    if (seedIds.length > 0) {
      // Fetch seed papers from DB
      const { data: seedPapers } = await supabase
        .from('papers')
        .select('*')
        .in('id', seedIds);

      const seeds = (seedPapers || []).map(p => ({
        id: p.id,
        version: p.version,
        title: p.title,
        abstract: p.abstract,
        authors: p.authors,
        categories: p.categories,
        published_at: p.published_at,
        pdf_url: p.pdf_url,
        abs_url: p.abs_url,
        code_url: p.code_url,
      }));

      if (seeds.length === 0) {
        return NextResponse.json({ items: [], nextCursor: null });
      }

      // Build candidates from overlapping categories
      const seedCats = Array.from(new Set(seeds.flatMap(s => s.categories)));
      const candidatesFromArxiv = await fetchRecentByCategories(
        seedCats.length > 0 ? seedCats : ['cs.AI', 'cs.LG'],
        100,
        14
      );

      // Filter out already-saved papers
      const filteredCandidates = candidatesFromArxiv.filter(
        paper => !excludedPaperIds.has(paper.id)
      );

      // Rank by seeds
      const ranked = rankBySeeds(seeds, filteredCandidates);
      const deduplicated = deduplicatePapers(ranked);
      const items = deduplicated.slice(0, 20);

      return NextResponse.json({
        items,
        nextCursor: null,
      }, {
        headers: {
          'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=300',
        },
      });
    }

    // Category-based browse
    if (categories.length > 0) {
      const papers = await fetchRecentByCategories(categories, 100, 14);
      const filteredPapers = papers.filter(
        paper => !excludedPaperIds.has(paper.id)
      );
      const deduplicated = deduplicatePapers(filteredPapers);
      const items = deduplicated.slice(0, 20);

      return NextResponse.json({
        items,
        nextCursor: null,
      }, {
        headers: {
          'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=300',
        },
      });
    }

    // Default: recent AI/ML papers
    const papers = await fetchRecentByCategories(['cs.AI', 'cs.LG'], 50, 7);
    const filteredPapers = papers.filter(
      paper => !excludedPaperIds.has(paper.id)
    );
    const deduplicated = deduplicatePapers(filteredPapers);
    const items = deduplicated.slice(0, 20);

    return NextResponse.json({
      items,
      nextCursor: null,
    }, {
      headers: {
        'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=300',
      },
    });
  } catch (error) {
    console.error('Error in /api/papers:', error);
    return NextResponse.json(
      { error: 'Failed to fetch papers' },
      { status: 500 }
    );
  }
}
