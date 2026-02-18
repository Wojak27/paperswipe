/**
 * Backfill NULL/empty abstracts by re-fetching from OpenAlex API.
 *
 * Usage:
 *   NEXT_PUBLIC_SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npx tsx scripts/backfill-abstracts.ts
 *
 * Or if .env.local is set up:
 *   npx tsx -r dotenv/config scripts/backfill-abstracts.ts dotenv_config_path=.env.local
 */

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

const BATCH_SIZE = 50;
const OPENALEX_DELAY_MS = 100; // polite rate limiting

function reconstructAbstract(invertedIndex: Record<string, number[]>): string {
  if (!invertedIndex || typeof invertedIndex !== 'object') return '';
  const words: string[] = [];
  for (const word in invertedIndex) {
    const positions = invertedIndex[word];
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      words[pos] = word;
    }
  }
  return words.filter(Boolean).join(' ');
}

async function fetchAbstractFromOpenAlex(openalexId: string): Promise<string | null> {
  // OpenAlex expects full URL format for the ID
  const url = `https://api.openalex.org/works/${openalexId}?select=abstract_inverted_index`;

  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'PaperSwipe/1.0 (mailto:contact@paperswipe.co)',
      },
    });

    if (!response.ok) {
      if (response.status === 404) return null;
      if (response.status === 429) {
        // Rate limited — wait and retry
        await new Promise(r => setTimeout(r, 5000));
        return fetchAbstractFromOpenAlex(openalexId);
      }
      console.warn(`  OpenAlex returned ${response.status} for ${openalexId}`);
      return null;
    }

    const data = await response.json();
    if (data.abstract_inverted_index) {
      return reconstructAbstract(data.abstract_inverted_index);
    }
    return null;
  } catch (error) {
    console.warn(`  Error fetching ${openalexId}:`, error);
    return null;
  }
}

async function main() {
  let totalUpdated = 0;
  let totalSkipped = 0;
  let hasMore = true;

  console.log('Backfilling NULL/empty abstracts from OpenAlex API...\n');

  while (hasMore) {
    // Fetch batch of works with missing abstracts
    const { data: works, error } = await supabase
      .from('works')
      .select('id')
      .or('abstract.is.null,abstract.eq.')
      .limit(BATCH_SIZE);

    if (error) {
      console.error('Error querying works:', error);
      break;
    }

    if (!works || works.length === 0) {
      hasMore = false;
      break;
    }

    console.log(`Processing batch of ${works.length} papers...`);

    for (const work of works) {
      const abstract = await fetchAbstractFromOpenAlex(work.id);

      if (abstract && abstract.trim().length > 0) {
        const { error: updateError } = await supabase
          .from('works')
          .update({ abstract })
          .eq('id', work.id);

        if (updateError) {
          console.warn(`  Failed to update ${work.id}:`, updateError.message);
        } else {
          totalUpdated++;
        }
      } else {
        // No abstract available from OpenAlex either
        totalSkipped++;
      }

      // Polite delay between API calls
      await new Promise(r => setTimeout(r, OPENALEX_DELAY_MS));
    }

    console.log(`  Updated: ${totalUpdated}, Skipped: ${totalSkipped}`);
  }

  console.log(`\nDone. Total updated: ${totalUpdated}, Total skipped (no abstract in OpenAlex): ${totalSkipped}`);
}

main().catch(console.error);
