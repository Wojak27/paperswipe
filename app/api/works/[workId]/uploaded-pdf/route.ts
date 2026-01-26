import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

/**
 * DELETE: Remove user's uploaded PDF for a work (to allow re-upload)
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

    // Extract short ID if full URL provided
    const shortId = workId.replace(/^https:\/\/openalex\.org\//, '');

    // Delete the user's work_pdf entry (trigger will handle reference counting)
    const { data, error } = await supabase
      .from('work_pdfs')
      .delete()
      .eq('work_id', shortId)
      .eq('uploaded_by', user.id)
      .select()
      .single();

    if (error) {
      // If no rows deleted, it means user doesn't have an upload for this work
      if (error.code === 'PGRST116') {
        return NextResponse.json(
          { error: 'No uploaded PDF found for this work' },
          { status: 404 }
        );
      }
      console.error('Error deleting uploaded PDF:', error);
      return NextResponse.json(
        { error: 'Failed to delete uploaded PDF' },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true, deleted: data });
  } catch (error) {
    console.error('Error in /api/works/[workId]/uploaded-pdf DELETE:', error);
    return NextResponse.json(
      { error: 'Internal error' },
      { status: 500 }
    );
  }
}

/**
 * GET: Check if user has an uploaded PDF for this work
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
        { hasUpload: false },
        { status: 200 }
      );
    }

    // Extract short ID if full URL provided
    const shortId = workId.replace(/^https:\/\/openalex\.org\//, '');

    // Check if user has an upload for this work
    const { data, error } = await supabase
      .from('work_pdfs')
      .select('pdf_hash, created_at, pdf_files(storage_path)')
      .eq('work_id', shortId)
      .eq('uploaded_by', user.id)
      .single();

    if (error || !data) {
      return NextResponse.json({ hasUpload: false });
    }

    // Get the PDF URL
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const pdfFiles = data.pdf_files as any;
    const storagePath = pdfFiles?.storage_path;
    const pdfUrl = storagePath
      ? `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/user-pdfs/${storagePath}`
      : undefined;

    return NextResponse.json({
      hasUpload: true,
      uploadedAt: data.created_at,
      pdfUrl,
    });
  } catch (error) {
    console.error('Error in /api/works/[workId]/uploaded-pdf GET:', error);
    return NextResponse.json({ hasUpload: false });
  }
}
