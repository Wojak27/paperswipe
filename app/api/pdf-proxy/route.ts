import { NextRequest, NextResponse } from 'next/server';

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
    // Fetch PDF from arXiv
    const pdfUrl = `https://arxiv.org/pdf/${paperId}.pdf`;
    const response = await fetch(pdfUrl);

    if (!response.ok) {
      return NextResponse.json(
        { error: 'Failed to fetch PDF from arXiv' },
        { status: response.status }
      );
    }

    // Get the PDF as a buffer
    const pdfBuffer = await response.arrayBuffer();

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
