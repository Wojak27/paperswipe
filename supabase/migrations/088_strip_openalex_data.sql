-- Strip unnecessary fields from works.openalex_data JSONB to reduce storage.
-- These fields are never read at runtime, already in dedicated columns,
-- or extracted to normalized tables via RPC functions.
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
          openalex_data ? 'abstract_inverted_index'
          OR openalex_data ? 'counts_by_year'
          OR openalex_data ? 'mesh'
          OR openalex_data ? 'sustainable_development_goals'
          OR openalex_data ? 'funders'
          OR openalex_data ? 'awards'
          OR openalex_data ? 'keywords'
        )
      LIMIT batch_size
    )
    UPDATE works w
    SET openalex_data = w.openalex_data
      - 'abstract_inverted_index'
      - 'counts_by_year'
      - 'mesh'
      - 'sustainable_development_goals'
      - 'fwci'
      - 'citation_normalized_percentile'
      - 'corresponding_author_ids'
      - 'corresponding_institution_ids'
      - 'countries_distinct_count'
      - 'institutions_distinct_count'
      - 'is_paratext'
      - 'is_xpac'
      - 'type_crossref'
      - 'indexed_in'
      - 'has_content'
      - 'updated_date'
      - 'created_date'
      - 'funders'
      - 'awards'
      - 'keywords'
      - 'locations_count'
      - 'referenced_works_count'
      - 'primary_topic'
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
