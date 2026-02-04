import { NextRequest, NextResponse } from 'next/server';
import { createClientFromRequest } from '@/lib/supabase/server';
import { createClient as createServiceClient } from '@supabase/supabase-js';

export const runtime = 'nodejs';

const MAX_FILE_SIZE = 4 * 1024 * 1024; // 4MB (Vercel serverless limit)
const FREE_TIER_UPLOAD_LIMIT = 10;

/**
 * Upload a PDF for a specific work
 * Handles deduplication by hash and tracks upload credits
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ workId: string }> }
) {
  try {
    const { workId } = await params;
    const supabase = await createClientFromRequest(request);

    // Check auth
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Extract short ID
    const shortId = workId.replace(/^https:\/\/openalex\.org\//, '');

    // Parse form data
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const hash = formData.get('hash') as string | null;
    const originalSize = parseInt(formData.get('originalSize') as string) || 0;

    if (!file || !hash) {
      return NextResponse.json(
        { error: 'Missing file or hash' },
        { status: 400 }
      );
    }

    // Validate file size
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: 'File too large. Maximum size is 4MB.' },
        { status: 400 }
      );
    }

    // Validate file type (basic check)
    if (file.type !== 'application/pdf') {
      return NextResponse.json(
        { error: 'File must be a PDF' },
        { status: 400 }
      );
    }

    // Verify work exists
    const { data: work, error: workError } = await supabase
      .from('works')
      .select('id, title')
      .eq('id', shortId)
      .single();

    if (workError || !work) {
      return NextResponse.json(
        { error: 'Work not found' },
        { status: 404 }
      );
    }

    // Check if user has upload credits (free tier)
    const { data: profile } = await supabase
      .from('profiles')
      .select('subscription_tier')
      .eq('user_id', user.id)
      .single();

    const isPro = profile?.subscription_tier === 'pro' || profile?.subscription_tier === 'lifetime' || profile?.subscription_tier === 'ultra';

    if (!isPro) {
      // Get or create upload credits record
      const { data: credits } = await supabase
        .from('user_upload_credits')
        .select('uploads_used')
        .eq('user_id', user.id)
        .single();

      const uploadsUsed = credits?.uploads_used || 0;

      if (uploadsUsed >= FREE_TIER_UPLOAD_LIMIT) {
        return NextResponse.json(
          { error: 'Upload limit reached. Upgrade to Pro for unlimited uploads.', reason: 'quota' },
          { status: 402 }
        );
      }
    }

    // Check if work already has a user-uploaded PDF
    const { data: existingWorkPdf } = await supabase
      .from('work_pdfs')
      .select('pdf_hash')
      .eq('work_id', shortId)
      .limit(1)
      .single();

    if (existingWorkPdf) {
      return NextResponse.json(
        { error: 'PDF already exists for this work', existingPdf: true },
        { status: 409 }
      );
    }

    // Use service role for storage operations
    const supabaseAdmin = createServiceClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false } }
    );

    // Check if this exact file already exists (by hash)
    const { data: existingFile } = await supabaseAdmin
      .from('pdf_files')
      .select('sha256_hash, storage_path')
      .eq('sha256_hash', hash)
      .single();

    let storagePath: string;

    if (existingFile) {
      // File already exists, reuse it
      storagePath = existingFile.storage_path;
    } else {
      // Upload new file to storage
      storagePath = `${hash}.pdf`;
      const arrayBuffer = await file.arrayBuffer();

      const { error: uploadError } = await supabaseAdmin.storage
        .from('user-pdfs')
        .upload(storagePath, arrayBuffer, {
          contentType: 'application/pdf',
          upsert: false,
        });

      if (uploadError) {
        console.error('Storage upload error:', uploadError);
        return NextResponse.json(
          { error: 'Failed to upload file' },
          { status: 500 }
        );
      }

      // Create pdf_files entry
      const { error: pdfFileError } = await supabaseAdmin
        .from('pdf_files')
        .insert({
          sha256_hash: hash,
          storage_path: storagePath,
          file_size: file.size,
          original_size: originalSize || file.size,
        });

      if (pdfFileError) {
        console.error('Error creating pdf_files entry:', pdfFileError);
        // Try to clean up the uploaded file
        await supabaseAdmin.storage.from('user-pdfs').remove([storagePath]);
        return NextResponse.json(
          { error: 'Failed to save file metadata' },
          { status: 500 }
        );
      }
    }

    // Create work_pdfs entry to link work to PDF
    const { error: workPdfError } = await supabaseAdmin
      .from('work_pdfs')
      .insert({
        work_id: shortId,
        pdf_hash: hash,
        uploaded_by: user.id,
        is_primary: true,
      });

    if (workPdfError) {
      console.error('Error creating work_pdfs entry:', workPdfError);
      return NextResponse.json(
        { error: 'Failed to link PDF to work' },
        { status: 500 }
      );
    }

    // Update upload credits for free tier users
    if (!isPro) {
      // Get current credits count
      const { data: currentCredits } = await supabase
        .from('user_upload_credits')
        .select('uploads_used')
        .eq('user_id', user.id)
        .single();

      const currentCount = currentCredits?.uploads_used || 0;

      await supabaseAdmin
        .from('user_upload_credits')
        .upsert({
          user_id: user.id,
          uploads_used: currentCount + 1,
          last_upload_at: new Date().toISOString(),
        });
    }

    // Generate public URL
    const { data: publicUrl } = supabaseAdmin.storage
      .from('user-pdfs')
      .getPublicUrl(storagePath);

    return NextResponse.json({
      success: true,
      pdfUrl: publicUrl.publicUrl,
      isDuplicate: !!existingFile,
      workId: shortId,
    });
  } catch (error) {
    console.error('Error in /api/works/[workId]/upload:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
