import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs'; // PDF parsing requires Node runtime

// Extract text from PDF using pdf.js with absolute path
async function parsePdf(buffer: Buffer): Promise<string> {
  try {
    // Use absolute path from project root for pnpm compatibility
    const projectRoot = process.cwd();
    const pdfjsPath = `${projectRoot}/node_modules/.pnpm/pdfjs-dist@5.4.296/node_modules/pdfjs-dist/build/pdf.mjs`;

    console.log('[parsePdf] Loading pdfjs from:', pdfjsPath);
    const pdfjsLib = await eval(`import('${pdfjsPath}')`);

    // Load the PDF document
    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(buffer),
      useSystemFonts: true,
    });

    const pdfDocument = await loadingTask.promise;
    const numPages = pdfDocument.numPages;

    console.log('[parsePdf] PDF has', numPages, 'pages');

    let fullText = '';

    // Extract text from each page
    for (let pageNum = 1; pageNum <= numPages; pageNum++) {
      const page = await pdfDocument.getPage(pageNum);
      const textContent = await page.getTextContent();

      // Combine text items into a single string
      const pageText = textContent.items
        .map((item: any) => item.str)
        .join(' ');

      fullText += pageText + '\n\n';
    }

    return fullText.trim();
  } catch (error) {
    console.error('[parsePdf] Error:', error);
    throw error;
  }
}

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

        console.log(`[extract-pdf] Processing ${file.name}, size: ${buffer.length} bytes`);

        // Parse PDF using pdf.js
        const extractedText = await parsePdf(buffer);

        console.log(`[extract-pdf] Extracted text length: ${extractedText?.length || 0} chars`);

        if (!extractedText || extractedText.trim().length === 0) {
          console.error(`[extract-pdf] No text extracted from ${file.name}`);
          results.push({
            filename: file.name,
            error: 'No text content found in PDF',
          });
          continue;
        }

        // Extract title
        const title = extractTitle(extractedText);
        console.log(`[extract-pdf] Extracted title: ${title || 'Unknown'}`);

        // Return the full text (limited to first 8000 chars for LLM processing)
        // This gives enough context for abstract, introduction, and key content
        const MAX_TEXT_LENGTH = 8000;
        const truncatedText = extractedText.substring(0, MAX_TEXT_LENGTH);

        results.push({
          filename: file.name,
          title: title || 'Unknown',
          text: truncatedText,
          success: true,
        });

        console.log(`[extract-pdf] Successfully processed ${file.name}`);
      } catch (error) {
        console.error(`[extract-pdf] Error parsing PDF ${file.name}:`, error);
        results.push({
          filename: file.name,
          error: `Failed to parse PDF: ${error instanceof Error ? error.message : 'Unknown error'}`,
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
