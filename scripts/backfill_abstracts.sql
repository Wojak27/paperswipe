-- Backfill NULL/empty abstracts from openalex_data.abstract_inverted_index
-- NOTE: This only works for papers that still have abstract_inverted_index
-- in their openalex_data (i.e., papers not yet stripped by Phase 1).
--
-- For papers already stripped, use the TypeScript backfill script instead:
--   npx tsx scripts/backfill-abstracts.ts
--
-- Run in Supabase SQL Editor. Click "Run" repeatedly until 0 rows.

UPDATE works w
SET abstract = reconstructed.abstract_text
FROM (
  SELECT
    id,
    (
      SELECT string_agg(word, ' ' ORDER BY pos)
      FROM (
        SELECT key AS word, jsonb_array_elements_text(value)::int AS pos
        FROM jsonb_each(openalex_data->'abstract_inverted_index')
      ) words
    ) AS abstract_text
  FROM works
  WHERE (abstract IS NULL OR abstract = '')
    AND openalex_data IS NOT NULL
    AND openalex_data ? 'abstract_inverted_index'
  LIMIT 1000
) reconstructed
WHERE w.id = reconstructed.id
  AND reconstructed.abstract_text IS NOT NULL
  AND reconstructed.abstract_text != '';
