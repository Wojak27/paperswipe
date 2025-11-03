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
    // For now, return a 404 to indicate no figure is available
    // This allows the UI to gracefully fall back to showing just the abstract
    // In the future, this could be enhanced with actual PDF processing
    // or by using arXiv's own preview system

    return NextResponse.json(
      { error: 'Figure extraction not available' },
      { status: 404 }
    );
  } catch (error) {
    console.error('Error generating figure preview:', error);
    return NextResponse.json(
      { error: 'Failed to generate figure preview' },
      { status: 500 }
    );
  }
}
