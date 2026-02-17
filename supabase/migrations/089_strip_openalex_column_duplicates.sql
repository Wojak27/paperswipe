-- Strip fields from works.openalex_data that are duplicated in dedicated columns.
-- These fields are already stored as proper columns on the works table or are unused.
-- Saves ~1.4 KB per paper.
--
-- Batched to avoid long-running locks. Idempotent (safe to re-run).

DO $$
DECLARE
  batch_size INT := 1000;
  rows_updated INT := 1;
  total_updated INT := 0;
BEGIN
  WHILE rows_updated > 0 LOOP
    WITH batch AS (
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
      LIMIT batch_size
    )
    UPDATE works w
    SET openalex_data = w.openalex_data
      -- Duplicated in works columns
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
      -- Not used by any read path
      - 'cited_by_percentile_year'
      - 'content_urls'
      - 'has_fulltext'
      - 'apc_list'
      - 'apc_paid'
      - 'institutions'
    FROM batch
    WHERE w.id = batch.id;

    GET DIAGNOSTICS rows_updated = ROW_COUNT;
    total_updated := total_updated + rows_updated;
    RAISE NOTICE 'Stripped batch of % rows (total: %)', rows_updated, total_updated;

    PERFORM pg_sleep(0.1);
  END LOOP;

  RAISE NOTICE 'Done. Total rows stripped: %', total_updated;
END $$;

-- After running this migration, manually run: VACUUM works;
-- (VACUUM cannot run inside a transaction/migration pipeline)
