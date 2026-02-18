import { NextRequest, NextResponse } from 'next/server';
import { createClientFromRequest, getAdminClient } from '@/lib/supabase/server';
import { fetchByDoi, searchByKeyword, stripOpenAlexData } from '@/lib/openalex';
import { convertOpenAlexToPaper } from '@/lib/papers';
import type { BibEntry } from '@/lib/bibtex-parser';

export const runtime = 'nodejs';
export const maxDuration = 120; // allow up to 2 min for large imports

function extractShortId(id: string): string {
  return id.replace(/^https:\/\/openalex\.org\//, '');
}

/**
 * Simple title similarity check — case-insensitive, ignoring punctuation.
 * Returns true if normalized titles match closely enough.
 */
function titlesMatch(a: string, b: string): boolean {
  const normalize = (s: string) =>
    s.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
  const na = normalize(a);
  const nb = normalize(b);
  if (!na || !nb) return false;
  // Exact match after normalization
  if (na === nb) return true;
  // One contains the other (handles subtitle differences)
  if (na.length > 20 && nb.length > 20) {
    if (na.includes(nb) || nb.includes(na)) return true;
  }
  return false;
}

// POST /api/projects/[id]/import - Bulk import papers from BibTeX entries
// Streams progress events as newline-delimited JSON
export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const supabase = await createClientFromRequest(request);
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let entries: BibEntry[];
  try {
    const body = await request.json();
    entries = body.entries;

    if (!entries?.length) {
      return NextResponse.json({ error: 'No entries provided' }, { status: 400 });
    }

    if (entries.length > 500) {
      return NextResponse.json({ error: 'Too many entries (max 500)' }, { status: 400 });
    }
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }

  // Verify project belongs to user
  const { data: project, error: projectError } = await supabase
    .from('projects')
    .select('id')
    .eq('id', params.id)
    .eq('user_id', user.id)
    .single();

  if (projectError || !project) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 });
  }

  const supabaseAdmin = getAdminClient();

  // Get existing works in this project for duplicate detection
  const { data: existingWorks } = await supabaseAdmin
    .from('project_works')
    .select('work_id')
    .eq('project_id', params.id);

  const existingWorkIds = new Set((existingWorks || []).map(w => w.work_id));

  // Also build a DOI→work_id map from existing works for DOI-based dedup
  const existingDois = new Set<string>();
  if (existingWorks?.length) {
    const { data: worksData } = await supabaseAdmin
      .from('works')
      .select('id, doi')
      .in('id', existingWorks.map(w => w.work_id));
    for (const w of worksData || []) {
      if (w.doi) existingDois.add(w.doi.toLowerCase());
    }
  }

  const encoder = new TextEncoder();
  const total = entries.length;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(JSON.stringify(data) + '\n'));
      };

      const added: Array<{ id: string; title: string; doi?: string }> = [];
      const duplicates: Array<{ title?: string; doi?: string }> = [];
      const unresolved: Array<{ title?: string; doi?: string }> = [];

      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];

        // Send progress event
        send({
          type: 'progress',
          current: i + 1,
          total,
          title: entry.title || 'Unknown entry',
        });

        try {
          let paper = null;

          // 1) Try DOI lookup first
          if (entry.doi) {
            const cleanDoi = entry.doi.replace(/^https?:\/\/doi\.org\//, '');
            // Check for duplicate by DOI before even fetching
            if (existingDois.has(cleanDoi.toLowerCase())) {
              duplicates.push({ title: entry.title, doi: cleanDoi });
              continue;
            }
            paper = await fetchByDoi(cleanDoi);
          }

          // 2) Fallback to title search
          if (!paper && entry.title) {
            const results = await searchByKeyword(entry.title);
            // Find a result whose title closely matches
            paper = results.find(r => r.title && entry.title && titlesMatch(r.title, entry.title)) || null;
          }

          if (!paper) {
            unresolved.push({ title: entry.title, doi: entry.doi });
            continue;
          }

          const shortId = extractShortId(paper.id);

          // Check for duplicate by work ID
          if (existingWorkIds.has(shortId)) {
            duplicates.push({ title: entry.title, doi: entry.doi });
            continue;
          }

          // Upsert to works table
          await supabaseAdmin
            .from('works')
            .upsert({
              id: shortId,
              doi: paper.doi || null,
              title: paper.title || 'Untitled',
              abstract: convertOpenAlexToPaper(paper).abstract || null,
              publication_date: paper.publication_date || null,
              publication_year: paper.publication_year || null,
              type: paper.type || null,
              language: paper.language || null,
              cited_by_count: paper.cited_by_count || 0,
              is_retracted: paper.is_retracted || false,
              is_oa: paper.open_access?.is_oa || false,
              oa_status: paper.open_access?.oa_status || null,
              oa_url: paper.open_access?.oa_url || null,
              pdf_url: paper.primary_location?.pdf_url || paper.open_access?.oa_url || null,
              openalex_data: stripOpenAlexData(paper),
              last_updated_at: new Date().toISOString(),
            }, { onConflict: 'id' });

          // Extract junction table data
          await Promise.all([
            supabaseAdmin.rpc('extract_work_authors', { p_work_id: shortId, p_openalex_data: paper }),
            supabaseAdmin.rpc('extract_work_sources', { p_work_id: shortId, p_openalex_data: paper }),
            supabaseAdmin.rpc('extract_work_references', { p_work_id: shortId, p_openalex_data: paper }),
            supabaseAdmin.rpc('extract_work_related', { p_work_id: shortId, p_openalex_data: paper }),
          ]);

          // Add to project
          await supabaseAdmin
            .from('project_works')
            .upsert({
              project_id: params.id,
              work_id: shortId,
            }, { onConflict: 'project_id,work_id' });

          existingWorkIds.add(shortId);
          if (paper.doi) existingDois.add(paper.doi.toLowerCase());

          added.push({
            id: shortId,
            title: paper.title || 'Untitled',
            doi: paper.doi || undefined,
          });
        } catch (err) {
          console.error(`[Import] Error processing entry "${entry.title}":`, err);
          unresolved.push({ title: entry.title, doi: entry.doi });
        }
      }

      // Send final results
      send({ type: 'done', added, duplicates, unresolved });
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Transfer-Encoding': 'chunked',
      'Cache-Control': 'no-cache',
    },
  });
}
