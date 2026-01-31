import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isAdmin } from '@/lib/admin';

export async function POST(request: NextRequest) {
    const supabase = await createClient();

    const { data: { user }, error } = await supabase.auth.getUser();

    if (error || !user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const userIsAdmin = await isAdmin(user.id);
    if (!userIsAdmin) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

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
