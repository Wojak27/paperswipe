import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
    const supabase = await createClient();

    // 1. Verify Authentication (Admin only)
    // This depends on how isAdmin is implemented. 
    // For now, checks if user is authenticated and potentially has an admin role/claim.
    // Assuming basic auth for now as per `app/admin/layout.tsx` checks.
    const { data: { user }, error } = await supabase.auth.getUser();

    if (error || !user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Optional: Check strict admin role here if you have it in metadata
    // const isAdmin = user.app_metadata?.claims?.admin;

    // 2. Trigger the Ingestion Job
    try {
        const ingestUrl = `${process.env.NEXT_PUBLIC_APP_URL}/api/jobs/ingest`;
        const cronSecret = process.env.CRON_SECRET || '';

        const response = await fetch(ingestUrl, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${cronSecret}`,
            }
        });

        if (!response.ok) {
            throw new Error(`Ingest job failed with status ${response.status}`);
        }

        const result = await response.json();
        return NextResponse.json(result);

    } catch (error: any) {
        console.error('[Admin] Failed to trigger ingest:', error);
        return NextResponse.json({ error: error.message || 'Failed to trigger ingestion' }, { status: 500 });
    }
}
