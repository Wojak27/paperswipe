import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'edge';

interface Annotation {
  id: string;
  annotation_data: Record<string, unknown>;
  page_number: number | null;
  annotation_type: string;
  created_at: string;
  updated_at: string;
}

/**
 * GET: Fetch all annotations for a work
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ workId: string }> }
) {
  try {
    const { workId } = await params;
    const supabase = await createClient();

    // Check authentication
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    // Extract short ID if full URL provided
    const shortId = workId.replace(/^https:\/\/openalex\.org\//, '');

    // Get optional project_id from query params
    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get('projectId');

    let query = supabase
      .from('pdf_annotations')
      .select('id, annotation_data, page_number, annotation_type, created_at, updated_at')
      .eq('work_id', shortId)
      .eq('user_id', user.id)
      .order('page_number', { ascending: true })
      .order('created_at', { ascending: true });

    if (projectId) {
      query = query.eq('project_id', projectId);
    }

    const { data: annotations, error } = await query;

    if (error) {
      console.error('Error fetching annotations:', error);
      return NextResponse.json({ annotations: [] });
    }

    return NextResponse.json({ annotations: annotations || [] });
  } catch (error) {
    console.error('Error in /api/works/[workId]/annotations GET:', error);
    return NextResponse.json({ annotations: [] });
  }
}

/**
 * POST: Create a new annotation
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ workId: string }> }
) {
  try {
    const { workId } = await params;
    const supabase = await createClient();

    // Check authentication
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    // Extract short ID if full URL provided
    const shortId = workId.replace(/^https:\/\/openalex\.org\//, '');

    const body = await request.json();
    const { annotation_data, page_number, annotation_type, project_id } = body;

    if (!annotation_data || !annotation_type) {
      return NextResponse.json(
        { error: 'annotation_data and annotation_type are required' },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from('pdf_annotations')
      .insert({
        user_id: user.id,
        work_id: shortId,
        project_id: project_id || null,
        annotation_data,
        page_number: page_number ?? null,
        annotation_type,
      })
      .select()
      .single();

    if (error) {
      console.error('Error creating annotation:', error);
      return NextResponse.json(
        { error: 'Failed to create annotation' },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true, annotation: data });
  } catch (error) {
    console.error('Error in /api/works/[workId]/annotations POST:', error);
    return NextResponse.json(
      { error: 'Internal error' },
      { status: 500 }
    );
  }
}

/**
 * PUT: Update an annotation
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ workId: string }> }
) {
  try {
    const { workId } = await params;
    const supabase = await createClient();

    // Check authentication
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { id, annotation_data } = body;

    if (!id || !annotation_data) {
      return NextResponse.json(
        { error: 'id and annotation_data are required' },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from('pdf_annotations')
      .update({ annotation_data })
      .eq('id', id)
      .eq('user_id', user.id) // Ensure user owns the annotation
      .select()
      .single();

    if (error) {
      console.error('Error updating annotation:', error);
      return NextResponse.json(
        { error: 'Failed to update annotation' },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true, annotation: data });
  } catch (error) {
    console.error('Error in /api/works/[workId]/annotations PUT:', error);
    return NextResponse.json(
      { error: 'Internal error' },
      { status: 500 }
    );
  }
}

/**
 * DELETE: Delete an annotation
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ workId: string }> }
) {
  try {
    const { workId } = await params;
    const supabase = await createClient();

    // Check authentication
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const annotationId = searchParams.get('id');

    if (!annotationId) {
      return NextResponse.json(
        { error: 'id query parameter is required' },
        { status: 400 }
      );
    }

    const { error } = await supabase
      .from('pdf_annotations')
      .delete()
      .eq('id', annotationId)
      .eq('user_id', user.id); // Ensure user owns the annotation

    if (error) {
      console.error('Error deleting annotation:', error);
      return NextResponse.json(
        { error: 'Failed to delete annotation' },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error in /api/works/[workId]/annotations DELETE:', error);
    return NextResponse.json(
      { error: 'Internal error' },
      { status: 500 }
    );
  }
}

/**
 * PATCH: Bulk save/sync annotations
 * This is useful for batch operations when the PDF viewer sends all annotations at once
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ workId: string }> }
) {
  try {
    const { workId } = await params;
    const supabase = await createClient();

    // Check authentication
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    // Extract short ID if full URL provided
    const shortId = workId.replace(/^https:\/\/openalex\.org\//, '');

    const body = await request.json();
    const { annotations, project_id } = body;

    if (!Array.isArray(annotations)) {
      return NextResponse.json(
        { error: 'annotations array is required' },
        { status: 400 }
      );
    }

    // Delete existing annotations for this work/user/project
    const deleteQuery = supabase
      .from('pdf_annotations')
      .delete()
      .eq('work_id', shortId)
      .eq('user_id', user.id);

    if (project_id) {
      deleteQuery.eq('project_id', project_id);
    }

    await deleteQuery;

    // Insert new annotations if any
    if (annotations.length > 0) {
      const annotationsToInsert = annotations.map((ann: {
        annotation_data: Record<string, unknown>;
        page_number?: number;
        annotation_type: string;
      }) => ({
        user_id: user.id,
        work_id: shortId,
        project_id: project_id || null,
        annotation_data: ann.annotation_data,
        page_number: ann.page_number ?? null,
        annotation_type: ann.annotation_type,
      }));

      const { error } = await supabase
        .from('pdf_annotations')
        .insert(annotationsToInsert);

      if (error) {
        console.error('Error saving annotations:', error);
        return NextResponse.json(
          { error: 'Failed to save annotations' },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({ success: true, count: annotations.length });
  } catch (error) {
    console.error('Error in /api/works/[workId]/annotations PATCH:', error);
    return NextResponse.json(
      { error: 'Internal error' },
      { status: 500 }
    );
  }
}
