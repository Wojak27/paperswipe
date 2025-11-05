import { NextRequest, NextResponse } from 'next/server';
import * as pdfParse from 'pdf-parse';

export const runtime = 'nodejs'; // PDF parsing requires Node runtime

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const MAX_FILES = 5;

// Heuristic to extract title from PDF text
function extractTitle(text: string): string | null {
  // Get first 2000 characters (usually contains title)
  const firstPart = text.substring(0, 2000);

  // Split into lines
  const lines = firstPart.split('\n').map(l => l.trim()).filter(l => l.length > 0);

  if (lines.length === 0) return null;

  // Title is usually:
  // - One of the first 5 lines
  // - Longer than 10 characters
  // - Shorter than 200 characters
  // - Not all uppercase (unless it's an acronym)
  // - Doesn't start with common non-title words

  const skipWords = ['abstract', 'introduction', 'preprint', 'arxiv', 'submitted', 'published'];

  for (let i = 0; i < Math.min(10, lines.length); i++) {
    const line = lines[i];

    // Skip very short or very long lines
    if (line.length < 10 || line.length > 200) continue;

    // Skip lines that are likely not titles
    const lowerLine = line.toLowerCase();
    if (skipWords.some(word => lowerLine.startsWith(word))) continue;

    // Skip lines with common metadata patterns
    if (lowerLine.includes('university') || lowerLine.includes('@') || lowerLine.includes('http')) continue;

    // This line is likely the title
    return line;
  }

  // Fallback: return first non-empty line
  return lines[0] || null;
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const files = formData.getAll('files') as File[];

    if (files.length === 0) {
      return NextResponse.json(
        { error: 'No files uploaded' },
        { status: 400 }
      );
    }

    if (files.length > MAX_FILES) {
      return NextResponse.json(
        { error: `Maximum ${MAX_FILES} files allowed` },
        { status: 400 }
      );
    }

    const results = [];

    for (const file of files) {
      // Check file size
      if (file.size > MAX_FILE_SIZE) {
        results.push({
          filename: file.name,
          error: 'File too large (max 10MB)',
        });
        continue;
      }

      // Check file type
      if (!file.name.toLowerCase().endsWith('.pdf')) {
        results.push({
          filename: file.name,
          error: 'Only PDF files are supported',
        });
        continue;
      }

      try {
        // Convert file to buffer
        const arrayBuffer = await file.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);

        // Parse PDF
        const data = await (pdfParse as any).default(buffer);

        // Extract title
        const title = extractTitle(data.text);

        if (!title) {
          results.push({
            filename: file.name,
            error: 'Could not extract title from PDF',
            extractedText: data.text.substring(0, 500), // Return first 500 chars for debugging
          });
          continue;
        }

        results.push({
          filename: file.name,
          title,
          success: true,
        });
      } catch (error) {
        console.error(`Error parsing PDF ${file.name}:`, error);
        results.push({
          filename: file.name,
          error: 'Failed to parse PDF',
        });
      }
    }

    return NextResponse.json({ results });
  } catch (error) {
    console.error('Error in PDF extraction:', error);
    return NextResponse.json(
      { error: 'Failed to process PDFs' },
      { status: 500 }
    );
  }
}
