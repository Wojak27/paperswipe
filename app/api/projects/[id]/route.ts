import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

// Helper function to generate a URL-friendly slug
function generateSlug(name: string): string {
  const baseSlug = name
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .trim();

  // Add a random suffix to ensure global uniqueness
  const randomSuffix = Math.random().toString(36).substring(2, 8);
  return `${baseSlug || 'reading-list'}-${randomSuffix}`;
}

// DELETE /api/projects/[id] - Delete a project (non-default only)
export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    // Verify project belongs to user and is not the default project
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id, is_default')
      .eq('id', params.id)
      .eq('user_id', user.id)
      .single();

    if (projectError || !project) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    if (project.is_default) {
      return NextResponse.json({ error: 'Cannot delete the default project' }, { status: 400 });
    }

    const { error } = await supabase
      .from('projects')
      .delete()
      .eq('id', params.id);

    if (error) throw error;

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    console.error('Error deleting project:', error);
    const errorMessage = error instanceof Error ? error.message : 'Failed to delete project';
    return NextResponse.json({ error: errorMessage }, { status: 500 });
  }
}

// PATCH /api/projects/[id] - Update project settings (is_public, slug, name)
export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { is_public, reading_list_name, sort_preference, name } = body;

    // Verify project belongs to user
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id, name, user_id, slug, is_public')
      .eq('id', params.id)
      .eq('user_id', user.id)
      .single();

    if (projectError || !project) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    const updateData: { is_public?: boolean; slug?: string | null; name?: string; sort_preference?: string } = {};

    if (sort_preference && ['newest', 'oldest', 'most_cited', 'least_cited', 'most_read', 'least_read'].includes(sort_preference)) {
      updateData.sort_preference = sort_preference;
    }

    if (typeof name === 'string' && name.trim()) {
      updateData.name = name.trim();
    }

    if (typeof is_public === 'boolean') {
      updateData.is_public = is_public;

      if (is_public && !project.slug) {
        // Use reading_list_name if provided, otherwise use project name
        const nameForSlug = reading_list_name || project.name;

        // Try to use the database function first, fall back to local generation
        const { data: slugData, error: slugError } = await supabase
          .rpc('generate_project_slug', {
            project_name: nameForSlug,
            project_user_id: user.id,
          });

        if (slugError) {
          console.error('Error generating slug via RPC:', slugError);
          // Fallback: generate slug locally with random suffix for uniqueness
          updateData.slug = generateSlug(nameForSlug);
        } else {
          updateData.slug = slugData;
        }

        // If a custom reading list name is provided, update the project name
        if (reading_list_name && reading_list_name !== project.name) {
          updateData.name = reading_list_name;
        }
      }
    }

    const { data: updatedProject, error } = await supabase
      .from('projects')
      .update(updateData)
      .eq('id', params.id)
      .select('id, name, is_public, slug')
      .single();

    if (error) throw error;

    return NextResponse.json({
      project: updatedProject,
    });
  } catch (error: unknown) {
    console.error('Error updating project:', error);
    const errorMessage = error instanceof Error ? error.message : 'Failed to update project';
    return NextResponse.json(
      { error: errorMessage },
      { status: 500 }
    );
  }
}
