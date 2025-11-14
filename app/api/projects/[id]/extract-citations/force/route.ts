import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { extractProjectCitations } from '@/lib/citation-extractor';

export const runtime = 'nodejs';
export const maxDuration = 300; // 5 minutes for batch extraction

/**
 * Force refresh citation extraction for all papers in a project
 * Clears all previous extraction data and re-extracts from scratch
 */
export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const projectId = params.id;

    // Get authenticated user
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Verify project ownership
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id, user_id')
      .eq('id', projectId)
      .eq('user_id', user.id)
      .single();

    if (projectError || !project) {
      return NextResponse.json(
        { error: 'Project not found' },
        { status: 404 }
      );
    }

    console.log(`[Force Refresh API] Clearing extraction data for project ${projectId}`);

    // Get all papers in the project
    const { data: projectPapers } = await supabase
      .from('project_papers')
      .select('paper_id')
      .eq('project_id', projectId);

    if (!projectPapers || projectPapers.length === 0) {
      return NextResponse.json({
        success: true,
        message: 'No papers in project',
        resetCount: 0,
      });
    }

    const paperIds = projectPapers.map((pp: any) => pp.paper_id);

    // Clear all extraction data for these papers
    const { error: clearError } = await supabase
      .from('papers')
      .update({
        citations_extracted_at: null,
        citation_extraction_error: null,
        citation_extraction_attempts: 0,
        cited_papers: [],
      })
      .in('id', paperIds);

    if (clearError) {
      console.error('[Force Refresh API] Error clearing extraction data:', clearError);
      return NextResponse.json(
        { error: 'Failed to clear extraction data' },
        { status: 500 }
      );
    }

    console.log(`[Force Refresh API] Cleared extraction data for ${paperIds.length} papers`);

    // Now extract citations fresh
    console.log(`[Force Refresh API] Starting fresh extraction for project ${projectId}`);
    const result = await extractProjectCitations(projectId, supabase);

    return NextResponse.json({
      success: true,
      projectId,
      resetCount: paperIds.length,
      extractedCount: result.successCount,
      successCount: result.successCount,
      failureCount: result.failureCount,
      errors: result.errors,
      message: `Force refreshed ${paperIds.length} papers: ${result.successCount} successful, ${result.failureCount} failed`,
    });
  } catch (error) {
    console.error('[Force Refresh API] Error:', error);
    return NextResponse.json(
      { error: 'Failed to force refresh citations' },
      { status: 500 }
    );
  }
}
