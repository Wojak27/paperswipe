import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
    const searchParams = request.nextUrl.searchParams;
    const stats = searchParams.get('stats');

    const supabase = await createClient();

    // 1. Stats Request
    if (stats === 'true') {
        const { count, error } = await supabase
            .from('works')
            .select('*', { count: 'exact', head: true });

        if (error) {
            return NextResponse.json({ error: 'Failed to fetch stats' }, { status: 500 });
        }
        return NextResponse.json({ totalWorks: count });
    }

    const query = searchParams.get('q');
    const offset = parseInt(searchParams.get('offset') || '0');
    const limit = Math.min(parseInt(searchParams.get('limit') || '50'), 100);

    if (!query) {
        // Return recent works if no query
        const { data: works } = await supabase
            .from('works')
            .select('id, title, abstract, publication_date, pdf_url, openalex_data')
            .order('publication_date', { ascending: false })
            .range(offset, offset + limit - 1);

        return NextResponse.json(works || []);
    }

    // Use the new RPC function for search (may need to be updated to search_works_local)
    const { data: works, error } = await supabase
        .rpc('search_works_local', {
            search_query: query,
            match_count: limit,
            offset_val: offset
        });

    if (error) {
        console.error('Search error:', error);
        return NextResponse.json({ error: 'Search failed' }, { status: 500 });
    }

    return NextResponse.json(works || []);
}
