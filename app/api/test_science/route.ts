
import { NextRequest, NextResponse } from 'next/server';
import { fetchByDoi, fetchByArxivId } from '@/lib/openalex';

export async function GET(req: NextRequest) {
    const results = {
        science: null as any,
        arxiv: null as any,
        arxivId: null as any,
        status: 'pending'
    };

    try {
        // Science DOI
        console.log('Testing Science DOI...');
        const scienceDoi = '10.1126/science.abo6241';
        results.science = await fetchByDoi(scienceDoi);

        // arXiv DOI
        console.log('Testing arXiv DOI...');
        const arxivDoi = '10.48550/arXiv.1706.03762';
        results.arxiv = await fetchByDoi(arxivDoi);

        // Explicit arXiv fetch
        console.log('Testing arXiv ID...');
        results.arxivId = await fetchByArxivId('1706.03762');

        results.status = 'completed';

        return NextResponse.json(results);
    } catch (error) {
        return NextResponse.json({ error: String(error) }, { status: 500 });
    }
}
