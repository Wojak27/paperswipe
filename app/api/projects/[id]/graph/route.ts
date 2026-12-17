import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

interface GraphNode {
  id: string;
  name: string;
  title?: string; // Full title (name may be truncated)
  val: number;
  color: string;
  inProject: boolean; // Flag to indicate if this is a project paper or external citation
  citationCount?: number; // Number of times this paper is cited
  publishedAt?: string; // Published date for time-based layout
  interactionStatus?: 'hot' | 'skip' | 'bookmark' | null; // User's interaction with this paper
}

interface GraphLink {
  source: string;
  target: string;
  value: number;
}

// GET /api/projects/[id]/graph - Get graph data for project papers
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    // Verify project belongs to user
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id')
      .eq('id', params.id)
      .eq('user_id', user.id)
      .single();

    if (projectError || !project) {
      return NextResponse.json(
        { error: 'Project not found' },
        { status: 404 }
      );
    }

    // Get all works in the project
    const { data: projectWorks, error: worksError } = await supabase
      .from('project_works')
      .select(`
        work_id,
        works (
          id,
          title,
          publication_date,
          openalex_data
        )
      `)
      .eq('project_id', params.id);

    if (worksError) {
      throw worksError;
    }

    if (!projectWorks || projectWorks.length === 0) {
      return NextResponse.json({
        nodes: [],
        links: []
      });
    }

    // Fetch user interactions for project papers
    const workIds = projectWorks.map((pw: any) => pw.work_id).filter(Boolean);
    const { data: interactions } = await supabase
      .from('work_interactions')
      .select('work_id, action')
      .eq('user_id', user.id)
      .in('work_id', workIds);

    const interactionMap = new Map<string, string>();
    if (interactions) {
      for (const i of interactions) {
        interactionMap.set(i.work_id, i.action);
      }
    }

    // Extract works (handle the nested structure from Supabase join)
    // Map works data to expected format using openalex_data
    const papers = projectWorks
      .map((pw: any) => {
        const w = pw.works;
        if (!w) return null;
        const openalexData = w.openalex_data || {};
        // Extract authors from openalex_data.authorships
        const authors = (openalexData.authorships || [])
          .map((a: any) => a?.author?.display_name)
          .filter(Boolean);
        // Extract categories/topics
        const categories = (openalexData.topics || [])
          .map((t: any) => t?.display_name)
          .filter(Boolean);
        // Extract referenced_works as cited_papers
        const cited_papers = openalexData.referenced_works || [];
        return {
          id: w.id,
          title: w.title,
          authors,
          categories,
          cited_papers,
          published_at: w.publication_date ||
            (openalexData.publication_year ? `${openalexData.publication_year}-01-01` : null)
        };
      })
      .filter((p): p is NonNullable<typeof p> => p !== null);

    // Build complete citation network with grey nodes for external citations
    const nodes: GraphNode[] = [];
    const links: GraphLink[] = [];
    const paperIdsSet = new Set(papers.map((p: any) => p.id));
    const externalCitations = new Set<string>();

    // Step 1: First pass - count incoming citations for each project paper
    const projectPaperCitationCounts = new Map<string, number>();
    papers.forEach((paper: any) => projectPaperCitationCounts.set(paper.id, 0));

    // Count how many times each project paper is cited by other project papers
    for (const paper of papers) {
      const citedPapers = paper.cited_papers || [];
      for (const citation of citedPapers) {
        let citationId: string;
        if (typeof citation === 'string') {
          if (citation.startsWith('{') && citation.includes('"id"')) {
            try {
              const parsed = JSON.parse(citation);
              citationId = parsed.id;
            } catch {
              citationId = citation;
            }
          } else {
            citationId = citation;
          }
        } else if (citation && typeof citation === 'object') {
          citationId = citation.id;
        } else {
          continue;
        }
        // If this citation is a project paper, increment its count
        if (paperIdsSet.has(citationId)) {
          projectPaperCitationCounts.set(
            citationId,
            (projectPaperCitationCounts.get(citationId) || 0) + 1
          );
        }
      }
    }

    // Step 2: Create nodes for project papers with interaction-based colors
    papers.forEach((paper: any) => {
      const citationCount = projectPaperCitationCounts.get(paper.id) || 0;
      const logSize = Math.log(citationCount + 1) / Math.log(2);
      const nodeVal = 12 + (logSize * 4); // Larger base size for better visibility

      const interaction = interactionMap.get(paper.id) as 'hot' | 'skip' | 'bookmark' | undefined;
      // Color based on interaction: hot=green, skip=red, bookmark=amber, unseen=blue
      let color = '#3b82f6'; // Default blue for unseen
      if (interaction === 'hot') color = '#22c55e'; // Green
      else if (interaction === 'skip') color = '#ef4444'; // Red
      else if (interaction === 'bookmark') color = '#f59e0b'; // Amber

      nodes.push({
        id: paper.id,
        name: paper.title.length > 50 ? paper.title.substring(0, 50) + '...' : paper.title,
        title: paper.title,
        val: nodeVal,
        color,
        inProject: true,
        citationCount,
        publishedAt: paper.published_at,
        interactionStatus: interaction || null
      });
    });

    // Step 3: Process citations for each paper
    // Build a map to store external citation metadata (id -> title)
    const externalCitationMetadata = new Map<string, string | undefined>();

    for (const paper of papers) {
      const citedPapers = paper.cited_papers || [];

      for (const citation of citedPapers) {
        // Handle both old format (string) and new format (CitationMetadata object)
        let citationId: string;
        let citationTitle: string | undefined;

        if (typeof citation === 'string') {
          // Check if it's a stringified JSON object (e.g., '{"id":"...","title":"..."}')
          if (citation.startsWith('{') && citation.includes('"id"')) {
            try {
              const parsed = JSON.parse(citation);
              citationId = parsed.id;
              citationTitle = parsed.title;
              if (!citationId || citationId.trim() === '') continue;
            } catch (e) {
              // If parsing fails, treat as a simple string
              if (!citation || citation.trim() === '') continue;
              citationId = citation;
              citationTitle = undefined;
            }
          } else {
            // Old format: simple string
            if (!citation || citation.trim() === '') continue;
            citationId = citation;
            citationTitle = undefined;
          }
        } else if (citation && typeof citation === 'object') {
          // New format: { id, title }
          citationId = citation.id;
          citationTitle = citation.title;
          if (!citationId || citationId.trim() === '') continue;
        } else {
          continue;
        }

        if (paperIdsSet.has(citationId)) {
          // Internal citation: project paper → project paper
          links.push({
            source: paper.id,
            target: citationId,
            value: 1
          });
        } else {
          // External citation: project paper → grey node
          externalCitations.add(citationId);
          // Store title if available
          if (citationTitle && !externalCitationMetadata.has(citationId)) {
            externalCitationMetadata.set(citationId, citationTitle);
          }
          links.push({
            source: paper.id,
            target: citationId,
            value: 1
          });
        }
      }
    }

    // Step 4: Create grey nodes for external citations
    // First, count how many times each external citation is referenced
    const externalCitationCounts = new Map<string, number>();
    externalCitations.forEach((citationId) => {
      let count = 0;
      for (const link of links) {
        if (link.target === citationId) {
          count++;
        }
      }
      externalCitationCounts.set(citationId, count);
    });

    // Resolve titles + publication years for external citations so the
    // temporal citation tree can place them on the time axis.
    const externalYears = new Map<string, number>();
    const allExternalIds = Array.from(externalCitations);
    const shortId = (id: string) => id.replace('https://openalex.org/', '');
    const byShortId = new Map(allExternalIds.map(id => [shortId(id), id]));

    if (allExternalIds.length > 0) {
      // Try our works table first (chunked to keep the query URL short)
      for (let i = 0; i < allExternalIds.length; i += 200) {
        const chunk = allExternalIds.slice(i, i + 200);
        const { data: existingWorks } = await supabase
          .from('works')
          .select('id, title, publication_year, publication_date')
          .in('id', chunk);
        for (const work of existingWorks || []) {
          if (work.title && !externalCitationMetadata.get(work.id)) {
            externalCitationMetadata.set(work.id, work.title);
          }
          const year = work.publication_year ||
            (work.publication_date ? new Date(work.publication_date).getUTCFullYear() : null);
          if (year) externalYears.set(work.id, year);
        }
      }

      // For anything still missing a title or year, ask OpenAlex in batches of 50
      const stillMissing = allExternalIds.filter(
        id => !externalCitationMetadata.get(id) || !externalYears.has(id)
      );
      const batches: string[][] = [];
      for (let i = 0; i < stillMissing.length; i += 50) {
        batches.push(stillMissing.slice(i, i + 50));
      }

      const fetchBatch = async (batch: string[]) => {
        try {
          const filter = batch.map(shortId).join('|');
          const res = await fetch(
            `https://api.openalex.org/works?filter=openalex:${filter}&select=id,title,publication_year&per_page=50`,
            { signal: AbortSignal.timeout(5000) }
          );
          if (!res.ok) return;
          const data = await res.json();
          for (const work of data.results || []) {
            const key = byShortId.get(shortId(work.id)) || work.id;
            if (work.title && !externalCitationMetadata.get(key)) {
              externalCitationMetadata.set(key, work.title);
            }
            if (work.publication_year) externalYears.set(key, work.publication_year);
          }
        } catch {
          // Timeout or error — skip, we'll fall back to formatted IDs / undated
        }
      };

      // Limited concurrency so large reference lists don't serialize 5s timeouts
      for (let i = 0; i < batches.length; i += 5) {
        await Promise.all(batches.slice(i, i + 5).map(fetchBatch));
      }
    }

    externalCitations.forEach((citationId) => {
      // Use title if available, otherwise format the ID nicely
      let displayName: string;
      const title = externalCitationMetadata.get(citationId);

      if (title) {
        // Use title (truncate if too long)
        displayName = title.length > 80 ? title.substring(0, 77) + '...' : title;
      } else {
        // Fallback to formatted ID
        displayName = citationId;

        // If it's an arXiv ID, format it nicely
        if (/^\d{4}\.\d{4,5}(v\d+)?$/.test(citationId)) {
          displayName = `arXiv:${citationId}`;
        }
        // If it's a DOI, show shortened version
        else if (citationId.startsWith('10.')) {
          displayName = `DOI:${citationId.substring(0, 20)}...`;
        }
        // Otherwise, truncate if needed
        else if (citationId.length > 50) {
          displayName = citationId.substring(0, 47) + '...';
        }
      }

      // Calculate node size using logarithmic scaling
      const citationCount = externalCitationCounts.get(citationId) || 1;
      const logSize = Math.log(citationCount + 1) / Math.log(3);
      const nodeVal = 6 + (logSize * 3); // Larger external nodes for better visibility

      nodes.push({
        id: citationId,
        name: displayName,
        title: title || displayName,
        val: nodeVal, // Now based on logarithmic citation count
        color: '#9ca3af', // Grey for external citations
        inProject: false,
        citationCount,
        publishedAt: externalYears.has(citationId)
          ? `${externalYears.get(citationId)}-01-01`
          : undefined
      });
    });

    console.log(`[Graph API] Generated graph with ${nodes.length} nodes (${papers.length} project, ${externalCitations.size} external) and ${links.length} links`);

    return NextResponse.json({
      nodes,
      links
    });
  } catch (error: any) {
    console.error('Error generating graph data:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to generate graph data' },
      { status: 500 }
    );
  }
}
