-- Phase 1: Strip unused/extracted fields from works.openalex_data
-- Run this in the Supabase SQL Editor.
-- Click "Run" repeatedly until it returns 0 rows.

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
FROM (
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
  LIMIT 5000
) batch
WHERE w.id = batch.id;
