import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { Logger } from '@/lib/logger';

export const maxDuration = 300; // 5 minutes (max for Vercel Pro)

export async function POST(request: NextRequest) {
    const logger = new Logger('download-pdfs');
    try {
        // Verify cron secret
        const authHeader = request.headers.get('authorization');
        if (process.env.CRON_SECRET && authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { paperIds } = await request.json();

        if (!paperIds || !Array.isArray(paperIds) || paperIds.length === 0) {
            return NextResponse.json({ message: 'No paper IDs provided' });
        }

        const supabase = await createServiceClient();

        // Fetch details for these papers
        const { data: papers } = await supabase
            .from('papers')
            .select('id, pdf_url, pdf_path')
            .in('id', paperIds)
            // Only download if we don't have a path yet
            .is('pdf_path', null);

        if (!papers || papers.length === 0) {
            return NextResponse.json({ message: 'No papers need PDF download' });
        }

        await logger.info(`Processing ${papers.length} papers for PDF download`);

        let successCount = 0;
        let failCount = 0;

        // Process in parallel with concurrency limit
        const BATCH_SIZE = 5;
        for (let i = 0; i < papers.length; i += BATCH_SIZE) {
            const batch = papers.slice(i, i + BATCH_SIZE);

            await Promise.all(batch.map(async (paper) => {
                try {
                    if (!paper.pdf_url) return;

                    // Download PDF
                    const response = await fetch(paper.pdf_url);
                    if (!response.ok) throw new Error(`Failed to fetch PDF: ${response.status}`);

                    const pdfBuffer = await response.arrayBuffer();
                    const filePath = `${paper.id}.pdf`;

                    // Upload to Supabase Storage
                    const { error: uploadError } = await supabase
                        .storage
                        .from('papers')
                        .upload(filePath, pdfBuffer, {
                            contentType: 'application/pdf',
                            upsert: true
                        });

                    if (uploadError) throw uploadError;

                    // Update paper record with path
                    const { error: updateError } = await supabase
                        .from('papers')
                        .update({ pdf_path: filePath })
                        .eq('id', paper.id);

                    if (updateError) throw updateError;

                    successCount++;
                } catch (error: any) {
                    await logger.error(`Failed to download PDF for ${paper.id}`, error);
                    failCount++;
                }
            }));

            // Brief pause to be nice to arXiv
            await new Promise(resolve => setTimeout(resolve, 1000));
        }

        await logger.info(`PDF Download complete. Success: ${successCount}, Failed: ${failCount}`);

        return NextResponse.json({
            success: true,
            processed: papers.length,
            downloaded: successCount,
            failed: failCount
        });

    } catch (error: any) {
        const logger = new Logger('download-pdfs');
        await logger.error('Critical error in PDF download job', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
