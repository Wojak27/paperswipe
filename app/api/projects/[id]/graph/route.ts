import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

interface GraphNode {
  id: string;
  name: string;
  val: number;
  color: string;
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

    // Create nodes for papers
    const nodes: GraphNode[] = papers.map((paper: any) => ({
      id: paper.id,
      name: paper.title.length > 50 ? paper.title.substring(0, 50) + '...' : paper.title,
      val: 10, // Node size
      color: '#3b82f6' // Blue color for paper nodes
    }));

    // Create links based on citations/references
    const links: GraphLink[] = [];
    const paperIdsSet = new Set(papers.map((p: any) => p.id));

    // Check each paper's cited_papers to see if they cite other papers in the project
    for (const paper of papers) {
      const citedPapers = paper.cited_papers || [];

      for (const refId of citedPapers) {
        // If this paper cites another paper in the project, create a link
        if (paperIdsSet.has(refId)) {
          links.push({
            source: paper.id,
            target: refId,
            value: 1 // Citation strength (could be weighted in the future)
          });
        }
      }
    }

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
