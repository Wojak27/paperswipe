-- Phase 2: Strip column-duplicate fields from works.openalex_data
-- Run this in the Supabase SQL Editor AFTER phase 1 completes.
-- Click "Run" repeatedly until it returns 0 rows.

UPDATE works w
SET openalex_data = w.openalex_data
  - 'id'
  - 'doi'
  - 'title'
  - 'display_name'
  - 'abstract'
  - 'publication_date'
  - 'publication_year'
  - 'type'
  - 'language'
  - 'cited_by_count'
  - 'is_retracted'
  - 'open_access'
  - 'cited_by_percentile_year'
  - 'content_urls'
  - 'has_fulltext'
  - 'apc_list'
  - 'apc_paid'
  - 'institutions'
FROM (
  SELECT id
  FROM works
  WHERE openalex_data IS NOT NULL
    AND openalex_data != '{}'::jsonb
    AND (
      openalex_data ? 'abstract'
      OR openalex_data ? 'title'
      OR openalex_data ? 'open_access'
      OR openalex_data ? 'display_name'
      OR openalex_data ? 'cited_by_percentile_year'
    )
  LIMIT 5000
) batch
WHERE w.id = batch.id;
