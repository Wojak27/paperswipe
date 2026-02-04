import { NextRequest, NextResponse } from 'next/server';
import { createClientFromRequest } from '@/lib/supabase/server';
import { createClient as createServiceClient } from '@supabase/supabase-js';

export const runtime = 'nodejs';

const FREE_TIER_UPLOAD_LIMIT = 10;

/**
 * Register a PDF that was uploaded directly to Supabase Storage.
 * This endpoint handles only database operations (no file in body),
 * so it is not subject to Vercel's ~4.5MB body size limit.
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

    const shortId = workId.replace(/^https:\/\/openalex\.org\//, '');

    const body = await request.json();
    const { hash, fileSize, originalSize } = body as {
      hash: string;
      fileSize: number;
      originalSize: number;
    };

    if (!hash || !fileSize) {
      return NextResponse.json(
        { error: 'Missing hash or fileSize' },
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

    // Check upload credits (free tier)
    const { data: profile } = await supabase
      .from('profiles')
      .select('subscription_tier')
      .eq('user_id', user.id)
      .single();

    const isPro = profile?.subscription_tier === 'pro' || profile?.subscription_tier === 'lifetime' || profile?.subscription_tier === 'ultra';

    if (!isPro) {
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

    const supabaseAdmin = createServiceClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false } }
    );

    const storagePath = `${hash}.pdf`;

    // Verify the file actually exists in storage
    const { data: fileData, error: fileError } = await supabaseAdmin.storage
      .from('user-pdfs')
      .download(storagePath);

    if (fileError || !fileData) {
      return NextResponse.json(
        { error: 'File not found in storage. Upload the file first.' },
        { status: 404 }
      );
    }

    // Check if this hash already exists in pdf_files (deduplication)
    const { data: existingFile } = await supabaseAdmin
      .from('pdf_files')
      .select('sha256_hash, storage_path')
      .eq('sha256_hash', hash)
      .single();

    if (!existingFile) {
      // Create pdf_files entry
      const { error: pdfFileError } = await supabaseAdmin
        .from('pdf_files')
        .insert({
          sha256_hash: hash,
          storage_path: storagePath,
          file_size: fileSize,
          original_size: originalSize || fileSize,
        });

      if (pdfFileError) {
        console.error('Error creating pdf_files entry:', pdfFileError);
        return NextResponse.json(
          { error: 'Failed to save file metadata' },
          { status: 500 }
        );
      }
    }

    // Create work_pdfs entry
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

    // Update upload credits for free tier
    if (!isPro) {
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
    console.error('Error in /api/works/[workId]/register-upload:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
