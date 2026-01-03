import * as openalex from './openalex';
import { DBPaper, convertOpenAlexToPaper } from './papers';
import { createClient } from './supabase/server';

/**
 * Discovery Service
 * 
 * Unified logic for discovering papers using OpenAlex's native graph capabilities.
 * Replaces the old ArXiv-centric logic.
 */

// Types for Discovery Query
export interface DiscoveryQuery {
    mode: 'trending' | 'related' | 'smart';
    seedId?: string;       // For 'related' mode
    topicIds?: string[];   // For 'trending' mode
    userId?: string;       // For 'smart' personalization
    limit?: number;
    offset?: number;
}

/**
 * Get Trending Topics Papers
 * Fetches recent papers from specific topics (or broad categories if no topics)
 */
export async function getTrendingPapers(
    topicIds: string[] = [],
    limit = 20,
    offset = 0
): Promise<DBPaper[]> {
    try {
        const filters: Record<string, string> = {
            from_publication_date: getRelativeDate(30), // Last 30 days
            sort: 'cited_by_count:desc', // Popular first
        };

        if (topicIds.length > 0) {
            // OpenAlex supports OR for topics: topics.id:T1|T2|T3
            filters['topics.id'] = topicIds.join('|');
        } else {
            // Default fallback: Broad AI concepts
            // C41008148 = Computer Science
            // C154945302 = Artificial Intelligence
            filters['concepts.id'] = 'C154945302';
        }

        const results = await openalex.advancedSearch({
            ...filters,
            maxResults: limit,
            page: Math.floor(offset / limit) + 1,
        });

        return results.map(convertOpenAlexToPaper);
    } catch (error) {
        console.error('[Discovery] Error fetching trending papers:', error);
        return [];
    }
}

/**
 * Get Related Papers (Graph Surfing)
 * Uses OpenAlex's "related_to" filter
 */
export async function getRelatedPapers(
    seedPaperId: string,
    limit = 20
): Promise<DBPaper[]> {
    try {
        // OpenAlex ID format validation
        const cleanId = seedPaperId.replace(/^W/, '');

        const results = await openalex.advancedSearch({
            'related_to': `W${cleanId}`,
            maxResults: limit,
        });

        return results.map(convertOpenAlexToPaper);
    } catch (error) {
        console.error('[Discovery] Error fetching related papers:', error);
        return [];
    }
}

/**
 * Main Entry Point for User Recommendations
 * Orchestrates the strategy based on available data
 */
export async function getRecommendedPapers(
    projectId: string,
    userId: string,
    cursorOffset = 0
): Promise<{ papers: DBPaper[], nextCursorString: string | null }> {

    const supabase = await createClient();

    // 1. Get Project Context (Papers in the project)
    const { data: projectPapers } = await supabase
        .from('project_papers')
        .select('paper_id')
        .eq('project_id', projectId)
        .order('added_at', { ascending: false })
        .limit(5);

    const seedIds = projectPapers?.map((p: any) => p.paper_id) || [];

    // 2. Determine Strategy
    // If we have papers, use Related/Graph strategy on the most recent one
    // If not, fall back to Trending Topics (AI by default)

    let papers: DBPaper[] = [];

    if (seedIds.length > 0 && cursorOffset < 100) { // arbitrary limit for related depth
        // Use the most recent paper as seed, cycle through seeds if paging
        const seedIndex = Math.floor(cursorOffset / 20) % seedIds.length;
        const currentSeed = seedIds[seedIndex];

        // We can't really "paginate" related_to easily beyond the first batch provided by OA
        // So we might switch seeds.
        console.log(`[Discovery] Using Related strategy with seed ${currentSeed}`);
        papers = await getRelatedPapers(currentSeed);

    } else {
        // Fallback: Trending
        console.log(`[Discovery] Using Trending strategy`);
        papers = await getTrendingPapers([], 20, cursorOffset);
    }

    // 3. Filter out seen papers (handled by caller usually, but good to fetch extra)

    return {
        papers,
        nextCursorString: papers.length > 0 ? (cursorOffset + 20).toString() : null
    };
}

// Helper
function getRelativeDate(daysAgo: number): string {
    const date = new Date();
    date.setDate(date.getDate() - daysAgo);
    return date.toISOString().split('T')[0];
}
