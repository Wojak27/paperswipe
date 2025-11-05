import { NextRequest, NextResponse } from 'next/server';
import { readFile } from 'fs/promises';
import { join } from 'path';

// Map demo paper IDs to local PDF files
const DEMO_PDFS: Record<string, string> = {
  'demo-how-to-read': 'HowtoReadPaper.pdf',
  'demo-attention': 'NIPS-2017-attention-is-all-you-need-Paper.pdf',
};

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const paperId = searchParams.get('paperId');

  if (!paperId) {
    return NextResponse.json(
      { error: 'Missing paperId parameter' },
      { status: 400 }
    );
  }

  try {
    // Check if this is a demo paper - serve from local files
    if (paperId in DEMO_PDFS) {
      const filename = DEMO_PDFS[paperId];
      const filePath = join(process.cwd(), 'public', filename);

      console.log('[pdf-proxy] Serving local demo PDF:', filename);
      const pdfBuffer = await readFile(filePath);

      return new NextResponse(pdfBuffer, {
        headers: {
          'Content-Type': 'application/pdf',
          'Cache-Control': 'public, max-age=31536000, immutable', // Cache forever for demo files
          'Access-Control-Allow-Origin': '*',
        },
      });
    }

    // Fetch PDF from arXiv with proper headers to avoid reCAPTCHA
    const pdfUrl = `https://arxiv.org/pdf/${paperId}.pdf`;
    console.log('[pdf-proxy] Fetching PDF:', pdfUrl, 'for paperId:', paperId);
    const response = await fetch(pdfUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'application/pdf,*/*',
        'Accept-Language': 'en-US,en;q=0.9',
        'Cache-Control': 'no-cache',
      },
    });

    if (!response.ok) {
      console.error('[pdf-proxy] Failed to fetch PDF:', response.status, response.statusText);
      return NextResponse.json(
        { error: 'Failed to fetch PDF from arXiv' },
        { status: response.status }
      );
    }

    const contentType = response.headers.get('content-type') || '';

    // Check if arXiv returned HTML (reCAPTCHA page) instead of PDF
    if (contentType.includes('text/html')) {
      console.error('[pdf-proxy] ArXiv returned HTML (likely reCAPTCHA), content-type:', contentType);
      return NextResponse.json(
        { error: 'ArXiv rate limiting detected. Please try again in a moment.' },
        { status: 429 }
      );
    }

    // Get the PDF as a buffer
    const pdfBuffer = await response.arrayBuffer();
    console.log('[pdf-proxy] PDF fetched successfully, size:', pdfBuffer.byteLength, 'content-type:', contentType);

    // Return the PDF with appropriate headers
    return new NextResponse(pdfBuffer, {
      headers: {
        'Content-Type': 'application/pdf',
        'Cache-Control': 'public, max-age=86400', // Cache for 24 hours
        'Access-Control-Allow-Origin': '*', // Allow CORS
      },
    });
  } catch (error) {
    console.error('Error proxying PDF:', error);
    return NextResponse.json(
      { error: 'Failed to proxy PDF' },
      { status: 500 }
    );
  }
}
