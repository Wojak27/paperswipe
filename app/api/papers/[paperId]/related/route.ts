/**
 * Related Papers API Endpoint
 *
 * Returns papers similar to a given seed paper using a hybrid approach:
 * 1. Vector similarity (50% weight) - Semantic content matching via embeddings
 * 2. Semantic Scholar recommendations (30% weight) - ML-based recommendations
 * 3. Co-citation analysis (20% weight) - Citation network overlap
 *
 * Implements graceful fallback if certain data sources are unavailable.
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getVectorSearchService } from '@/lib/vectorSearch';

const SEMANTIC_SCHOLAR_RECOMMENDATIONS_URL = 'https://api.semanticscholar.org/recommendations/v1/papers';

interface ScoredPaper {
  paperId: string;
  score: number;
  sources: string[]; // Which algorithms contributed to this result
}

/**
 * GET /api/papers/[paperId]/related
 *
 * Query params:
 * - limit: number of related papers to return (default 20)
 * - exclude: comma-separated list of paper IDs to exclude
 */
export async function GET(
  request: NextRequest,
  { params }: { params: { paperId: string } }
) {
  try {
    const paperId = params.paperId;
    const searchParams = request.nextUrl.searchParams;
    const limit = parseInt(searchParams.get('limit') || '20');
    const excludeParam = searchParams.get('exclude') || '';
    const excludeIds = excludeParam ? excludeParam.split(',') : [];

    console.log(`[Related Papers] Finding papers related to ${paperId}`);

    // Initialize scoring map
    const candidates = new Map<string, ScoredPaper>();

    // ========================================================================
    // Signal 1: Vector Similarity (50% weight)
    // ========================================================================
    try {
      const vectorSearch = getVectorSearchService();
      const vectorResults = await vectorSearch.findRelatedPapers(
        paperId,
        50, // Get more candidates for better ranking
        excludeIds
      );

      vectorResults.forEach((id, index) => {
        // Decreasing score based on rank: top result = 50 points, bottom = ~1 point
        const score = ((50 - index) / 50) * 0.5; // 50% weight

        const existing = candidates.get(id);
        if (existing) {
          existing.score += score;
          existing.sources.push('vector');
        } else {
          candidates.set(id, {
            paperId: id,
            score,
            sources: ['vector']
          });
        }
      });

      console.log(`[Related Papers] Vector similarity found ${vectorResults.length} candidates`);
    } catch (error) {
      console.log('[Related Papers] Vector similarity unavailable:', error);
    }

    // ========================================================================
    // Signal 2: Semantic Scholar Recommendations (30% weight)
    // ========================================================================
    try {
      // Convert arXiv ID to format Semantic Scholar expects: "arXiv:2103.00020"
      const paperIdForSS = paperId.match(/^\d{4}\.\d{4,5}(v\d+)?$/)
        ? `arXiv:${paperId.replace(/v\d+$/, '')}` // Remove version suffix
        : paperId;

      const ssResponse = await fetch(
        `${SEMANTIC_SCHOLAR_RECOMMENDATIONS_URL}/forpaper/${paperIdForSS}?fields=externalIds&limit=30`,
        {
          headers: {
            'Accept': 'application/json',
          },
        }
      );

      if (ssResponse.ok) {
        const data = await ssResponse.json();
        const recommendations = data.recommendedPapers || [];

        recommendations.forEach((paper: any, index: number) => {
          // Extract arXiv ID if available
          const arxivId = paper.externalIds?.ArXiv;
          if (!arxivId || excludeIds.includes(arxivId)) return;

          const score = ((30 - index) / 30) * 0.3; // 30% weight

          const existing = candidates.get(arxivId);
          if (existing) {
            existing.score += score;
            existing.sources.push('semantic_scholar');
          } else {
            candidates.set(arxivId, {
              paperId: arxivId,
              score,
              sources: ['semantic_scholar']
            });
          }
        });

        console.log(`[Related Papers] Semantic Scholar found ${recommendations.length} candidates`);
      } else {
        console.log(`[Related Papers] Semantic Scholar API returned ${ssResponse.status}`);
      }
    } catch (error) {
      console.log('[Related Papers] Semantic Scholar API unavailable:', error);
    }

    // ========================================================================
    // Signal 3: Co-Citation Analysis (20% weight)
    // ========================================================================
    try {
      const supabase = await createClient();

      // Get the seed paper's citations
      const { data: seedPaper } = await supabase
        .from('papers')
        .select('cited_papers')
        .eq('id', paperId)
        .single();

      if (seedPaper?.cited_papers && Array.isArray(seedPaper.cited_papers) && seedPaper.cited_papers.length > 0) {
        // Extract citation IDs (handle both string and {id, title} format)
        const seedCitations = seedPaper.cited_papers.map((c: any) =>
          typeof c === 'string' ? c : c.id
        ).filter((id: string) => id && id.trim() !== '');

        if (seedCitations.length > 0) {
          // Find other papers that cite the same references
          // This is co-citation analysis
          const { data: coCitedPapers } = await supabase
            .from('papers')
            .select('id, cited_papers')
            .neq('id', paperId)
            .not('cited_papers', 'is', null);

          if (coCitedPapers) {
            const overlapScores = new Map<string, number>();

            for (const paper of coCitedPapers) {
              if (!paper.cited_papers || !Array.isArray(paper.cited_papers)) continue;
              if (excludeIds.includes(paper.id)) continue;

              // Extract citation IDs
              const paperCitations = paper.cited_papers.map((c: any) =>
                typeof c === 'string' ? c : c.id
              ).filter((id: string) => id && id.trim() !== '');

              // Calculate overlap with seed paper's citations
              const overlap = paperCitations.filter((id: string) =>
                seedCitations.includes(id)
              ).length;

              if (overlap > 0) {
                // Normalize by the smaller citation list size (Jaccard-like)
                const normalizedOverlap = overlap / Math.min(seedCitations.length, paperCitations.length);
                overlapScores.set(paper.id, normalizedOverlap);
              }
            }

            // Sort by overlap score and take top 30
            const topCoCited = Array.from(overlapScores.entries())
              .sort((a, b) => b[1] - a[1])
              .slice(0, 30);

            topCoCited.forEach(([id, overlapScore], index) => {
              const score = (overlapScore * 0.2); // 20% weight

              const existing = candidates.get(id);
              if (existing) {
                existing.score += score;
                existing.sources.push('co_citation');
              } else {
                candidates.set(id, {
                  paperId: id,
                  score,
                  sources: ['co_citation']
                });
              }
            });

            console.log(`[Related Papers] Co-citation found ${topCoCited.length} candidates`);
          }
        }
      }
    } catch (error) {
      console.log('[Related Papers] Co-citation analysis unavailable:', error);
    }

    // ========================================================================
    // Combine and Rank Results
    // ========================================================================
    const rankedResults = Array.from(candidates.values())
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);

    console.log(`[Related Papers] Returning ${rankedResults.length} papers (from ${candidates.size} total candidates)`);

    // Fetch paper details for the top results
    if (rankedResults.length === 0) {
      return NextResponse.json({
        paperId,
        relatedPapers: [],
        message: 'No related papers found. This may be a new paper or lacks sufficient data.'
      });
    }

    const supabase = await createClient();
    const paperIds = rankedResults.map(r => r.paperId);

    const { data: papers, error: fetchError } = await supabase
      .from('papers')
      .select('id, title, abstract, authors, published, pdf_url, categories')
      .in('id', paperIds);

    if (fetchError) {
      console.error('[Related Papers] Error fetching paper details:', fetchError);
      return NextResponse.json({
        paperId,
        relatedPapers: rankedResults.map(r => ({ paperId: r.paperId }))
      });
    }

    // Reorder papers to match ranking and add metadata
    const papersMap = new Map(papers?.map(p => [p.id, p]) || []);
    const orderedPapers = rankedResults
      .map(r => ({
        ...papersMap.get(r.paperId),
        relevanceScore: r.score,
        sources: r.sources
      }))
      .filter(p => p.id); // Remove any that weren't found in DB

    return NextResponse.json({
      paperId,
      relatedPapers: orderedPapers,
      count: orderedPapers.length
    });

  } catch (error) {
    console.error('[Related Papers] Error:', error);
    return NextResponse.json(
      {
        error: 'Failed to find related papers',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}
