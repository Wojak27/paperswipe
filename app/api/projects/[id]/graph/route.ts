import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

interface GraphNode {
  id: string;
  name: string;
  val: number;
  color: string;
  inProject: boolean; // Flag to indicate if this is a project paper or external citation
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

    // Get all papers in the project
    const { data: projectPapers, error: papersError } = await supabase
      .from('project_papers')
      .select(`
        paper_id,
        papers (
          id,
          title,
          authors,
          categories,
          cited_papers
        )
      `)
      .eq('project_id', params.id);

    if (papersError) {
      throw papersError;
    }

    if (!projectPapers || projectPapers.length === 0) {
      return NextResponse.json({
        nodes: [],
        links: []
      });
    }

    // Extract papers (handle the nested structure from Supabase join)
    const papers = projectPapers
      .map((pp: any) => pp.papers)
      .filter((p: any) => p !== null);

    // Build complete citation network with grey nodes for external citations
    const nodes: GraphNode[] = [];
    const links: GraphLink[] = [];
    const paperIdsSet = new Set(papers.map((p: any) => p.id));
    const externalCitations = new Set<string>();

    // Step 1: Create nodes for project papers (blue)
    papers.forEach((paper: any) => {
      nodes.push({
        id: paper.id,
        name: paper.title.length > 50 ? paper.title.substring(0, 50) + '...' : paper.title,
        val: 10,
        color: '#3b82f6', // Blue for project papers
        inProject: true
      });
    });

    // Step 2: Process citations for each paper
    for (const paper of papers) {
      const citedPapers = paper.cited_papers || [];

      for (const citation of citedPapers) {
        if (!citation || citation.trim() === '') continue;

        if (paperIdsSet.has(citation)) {
          // Internal citation: project paper → project paper
          links.push({
            source: paper.id,
            target: citation,
            value: 1
          });
        } else {
          // External citation: project paper → grey node
          externalCitations.add(citation);
          links.push({
            source: paper.id,
            target: citation,
            value: 1
          });
        }
      }
    }

    // Step 3: Create grey nodes for external citations
    externalCitations.forEach((citation) => {
      // Extract a display name from the citation
      let displayName = citation;

      // If it's an arXiv ID, format it nicely
      if (/^\d{4}\.\d{4,5}(v\d+)?$/.test(citation)) {
        displayName = `arXiv:${citation}`;
      }
      // If it's a DOI, show shortened version
      else if (citation.startsWith('10.')) {
        displayName = `DOI:${citation.substring(0, 20)}...`;
      }
      // Otherwise, truncate if needed
      else if (citation.length > 50) {
        displayName = citation.substring(0, 47) + '...';
      }

      nodes.push({
        id: citation,
        name: displayName,
        val: 6, // Smaller size for external citations
        color: '#9ca3af', // Grey for external citations
        inProject: false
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
