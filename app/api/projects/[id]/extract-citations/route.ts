import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { extractProjectCitations } from '@/lib/citation-extractor';

export const runtime = 'nodejs';
export const maxDuration = 300; // 5 minutes for batch extraction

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

    // Extract citations for all papers in project
    console.log(`[Project Extract Citations API] Starting extraction for project ${projectId}`);
    const result = await extractProjectCitations(projectId, supabase);

    return NextResponse.json({
      success: true,
      projectId,
      extractedCount: result.successCount,
      successCount: result.successCount,
      failureCount: result.failureCount,
      errors: result.errors,
      message: `Extracted citations: ${result.successCount} successful, ${result.failureCount} failed`,
    });
  } catch (error) {
    console.error('[Project Extract Citations API] Error:', error);
    return NextResponse.json(
      { error: 'Failed to extract citations' },
      { status: 500 }
    );
  }
}
