import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'edge';

/**
 * Check if a user can upload a PDF for a specific work
 * Returns canUpload: true only if:
 * - Work exists in database
 * - Work has no accessible PDF (is_oa = false or pdf blocked)
 * - No user-uploaded PDF exists for this work yet
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ workId: string }> }
) {
  try {
    const { workId } = await params;
    const supabase = await createClient();

    // Extract short ID if full URL provided
    const shortId = workId.replace(/^https:\/\/openalex\.org\//, '');

    // Check if work exists
    const { data: work, error: workError } = await supabase
      .from('works')
      .select('id, title, is_oa, pdf_url, oa_url')
      .eq('id', shortId)
      .single();

    if (workError || !work) {
      return NextResponse.json(
        { canUpload: false, reason: 'Work not found' },
        { status: 404 }
      );
    }

    // Check if there's already a user-uploaded PDF for this work
    const { data: existingPdf } = await supabase
      .from('work_pdfs')
      .select('pdf_hash, pdf_files(storage_path)')
      .eq('work_id', shortId)
      .limit(1)
      .single();

    if (existingPdf) {
      // Get the PDF URL from storage path
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const pdfFiles = existingPdf.pdf_files as any;
      const storagePath = pdfFiles?.storage_path;
      const pdfUrl = storagePath
        ? `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/user-pdfs/${storagePath}`
        : undefined;

      return NextResponse.json({
        canUpload: false,
        reason: 'PDF already uploaded for this work',
        existingPdf: true,
        existingPdfUrl: pdfUrl,
      });
    }

    // If work is open access and has a PDF URL, upload not needed
    // (but we allow upload if PDF is blocked - that's determined client-side)
    // For now, we allow upload if:
    // - is_oa is false, OR
    // - pdf_url is null/empty
    const hasAccessiblePdf = work.is_oa && (work.pdf_url || work.oa_url);

    return NextResponse.json({
      canUpload: !hasAccessiblePdf,
      reason: hasAccessiblePdf ? 'Work already has accessible PDF' : undefined,
      existingPdf: false,
      work: {
        id: work.id,
        title: work.title,
        is_oa: work.is_oa,
      },
    });
  } catch (error) {
    console.error('Error in /api/works/[workId]/can-upload:', error);
    return NextResponse.json(
      { canUpload: false, reason: 'Internal error' },
      { status: 500 }
    );
  }
}
