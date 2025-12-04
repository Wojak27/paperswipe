import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin';
import { createServiceClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

export interface PaperStats {
  overview: {
    total: number;
    withCitations: number;
    citationCoverage: number;
    withEmbeddings: number;
    embeddingCoverage: number;
    recentCount: number; // last 7 days
  };
  bySource: Array<{ source: string; count: number }>;
  byVenue: Array<{ venue: string; count: number; avgCitations: number }>;
  byYear: Array<{ year: number; count: number }>;
  citationSources: Array<{ source: string; count: number }>;
  openAccessStatus: Array<{ status: string; count: number }>;
  recentIngestion: Array<{ date: string; count: number }>;
  dataQuality: {
    completeMetadata: number;
    missingVenue: number;
    missingYear: number;
    missingCitations: number;
    totalPapers: number;
  };
}

export async function GET(): Promise<NextResponse<PaperStats | { error: string }>> {
  try {
    // Verify admin access
    await requireAdmin();

    const supabase = await createServiceClient();

    // 1. Total counts and citation coverage
    const { data: citationCoverage } = await supabase
      .from('papers')
      .select('citation_count', { count: 'exact', head: false });

    const totalPapers = citationCoverage?.length || 0;
    const withCitations = citationCoverage?.filter(p => p.citation_count !== null).length || 0;

    // 2. Embedding coverage
    const { data: recentPapersData } = await supabase
      .from('papers')
      .select('id', { head: false });

    const recentPaperIds = recentPapersData?.map((p: any) => p.id) || [];

    const { data: embeddingsData } = await supabase
      .from('paper_embeddings')
      .select('paper_id');

    const embeddingSet = new Set(embeddingsData?.map((e: any) => e.paper_id) || []);
    const withEmbeddings = embeddingSet.size;

    // 3. Papers by source (all papers are currently arXiv)
    const bySource: Array<{ source: string; count: number }> = [
      { source: 'arxiv', count: totalPapers }
    ];

    // 4. Papers by venue (top 10) - venues not yet populated in current schema
    const byVenue: Array<{ venue: string; count: number; avgCitations: number }> = [];

    // 5. Papers by year (last 5 years)
    const { data: byYearRaw } = await supabase
      .from('papers')
      .select('year')
      .not('year', 'is', null)
      .throwOnError();

    const yearMap: Record<number, number> = {};
    const currentYear = new Date().getFullYear();

    (byYearRaw || []).forEach((p: any) => {
      if (p.year && p.year >= currentYear - 5) {
        yearMap[p.year] = (yearMap[p.year] || 0) + 1;
      }
    });

    const byYear = Object.entries(yearMap)
      .map(([year, count]) => ({ year: parseInt(year), count }))
      .sort((a, b) => b.year - a.year);

    // 6. Citation sources - not yet populated in current schema
    const citationSources: Array<{ source: string; count: number }> = [];

    // 7. Open access status - not yet populated in current schema
    const openAccessStatus: Array<{ status: string; count: number }> = [];

    // 8. Recent ingestion (last 30 days)
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

    const { data: recentIngestRaw } = await supabase
      .from('papers')
      .select('first_seen_at')
      .gte('first_seen_at', thirtyDaysAgo)
      .throwOnError();

    const ingestMap: Record<string, number> = {};

    (recentIngestRaw || []).forEach((p: any) => {
      if (p.first_seen_at) {
        const date = new Date(p.first_seen_at).toISOString().split('T')[0];
        ingestMap[date] = (ingestMap[date] || 0) + 1;
      }
    });

    const recentIngestion = Object.entries(ingestMap)
      .map(([date, count]) => ({ date, count }))
      .sort((a, b) => b.date.localeCompare(a.date));

    // 9. Data quality metrics
    const { data: qualityRaw } = await supabase
      .from('papers')
      .select('id, published_at')
      .throwOnError();

    // For now, assume all papers with published_at have complete metadata
    let completeMetadata = qualityRaw?.filter((p: any) => p.published_at).length || 0;
    let missingVenue = totalPapers; // No venue field in current schema
    let missingYear = 0; // Year is parsed from published_at, so generally available
    let missingCitations = totalPapers - withCitations; // Based on citation_count field

    // 10. Recent papers embedding coverage
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

    const { data: recentPapers } = await supabase
      .from('papers')
      .select('id')
      .gte('first_seen_at', sevenDaysAgo)
      .throwOnError();

    const recentCount = recentPapers?.length || 0;

    // Compile results
    const stats: PaperStats = {
      overview: {
        total: totalPapers,
        withCitations,
        citationCoverage: totalPapers > 0 ? Math.round((withCitations / totalPapers) * 1000) / 10 : 0,
        withEmbeddings,
        embeddingCoverage: totalPapers > 0 ? Math.round((withEmbeddings / totalPapers) * 1000) / 10 : 0,
        recentCount,
      },
      bySource,
      byVenue,
      byYear,
      citationSources,
      openAccessStatus,
      recentIngestion,
      dataQuality: {
        completeMetadata,
        missingVenue,
        missingYear,
        missingCitations,
        totalPapers,
      },
    };

    return NextResponse.json(stats);
  } catch (error: any) {
    console.error('[Admin Paper Stats] Error:', error);

    // Check if it's an auth error
    if (error.message?.includes('not an admin')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    return NextResponse.json({ error: 'Failed to fetch paper stats' }, { status: 500 });
  }
}
