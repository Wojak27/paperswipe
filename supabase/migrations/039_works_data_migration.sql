-- Migration Part 4: Data migration from papers to works
-- Extracts short OpenAlex IDs from full URLs

-- Migrate papers that have openalex_data to works table
-- Convert full URL IDs to short IDs (https://openalex.org/W123 -> W123)
INSERT INTO works (
  id,
  doi,
  title,
  abstract,
  publication_date,
  publication_year,
  type,
  language,
  cited_by_count,
  is_retracted,
  is_oa,
  oa_status,
  oa_url,
  pdf_url,
  openalex_data,
  last_updated_at,
  created_at
)
SELECT
  -- Extract short ID from full URL
  regexp_replace(COALESCE(openalex_data->>'id', id), '^https://openalex\.org/', '') as id,
  openalex_data->>'doi' as doi,
  COALESCE(title, openalex_data->>'title', 'Unknown Title') as title,
  COALESCE(abstract, '') as abstract,
  CASE
    WHEN openalex_data->>'publication_date' IS NOT NULL
    THEN (openalex_data->>'publication_date')::date
    ELSE published_at::date
  END as publication_date,
  (openalex_data->>'publication_year')::integer as publication_year,
  openalex_data->>'type' as type,
  openalex_data->>'language' as language,
  COALESCE((openalex_data->>'cited_by_count')::integer, 0) as cited_by_count,
  COALESCE((openalex_data->>'is_retracted')::boolean, false) as is_retracted,
  COALESCE((openalex_data->'open_access'->>'is_oa')::boolean, false) as is_oa,
  openalex_data->'open_access'->>'oa_status' as oa_status,
  openalex_data->'open_access'->>'oa_url' as oa_url,
  COALESCE(pdf_url, openalex_data->'primary_location'->>'pdf_url', openalex_data->'open_access'->>'oa_url') as pdf_url,
  COALESCE(openalex_data, '{}'::jsonb) as openalex_data,
  NOW() as last_updated_at,
  COALESCE(first_seen_at, NOW()) as created_at
FROM papers
WHERE openalex_data IS NOT NULL
  AND openalex_data != '{}'::jsonb
  AND openalex_data->>'id' IS NOT NULL
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  abstract = EXCLUDED.abstract,
  openalex_data = EXCLUDED.openalex_data,
  last_updated_at = NOW();

-- Extract authors, sources, references, and related works for migrated works
DO $$
DECLARE
  work_record RECORD;
BEGIN
  FOR work_record IN
    SELECT id, openalex_data FROM works
    WHERE openalex_data IS NOT NULL AND openalex_data != '{}'::jsonb
  LOOP
    PERFORM extract_work_authors(work_record.id, work_record.openalex_data);
    PERFORM extract_work_sources(work_record.id, work_record.openalex_data);
    PERFORM extract_work_references(work_record.id, work_record.openalex_data);
    PERFORM extract_work_related(work_record.id, work_record.openalex_data);
  END LOOP;
END $$;

-- Migrate project_papers to project_works
-- Convert paper IDs to short OpenAlex IDs
INSERT INTO project_works (project_id, work_id, added_at)
SELECT
  pp.project_id,
  regexp_replace(COALESCE(p.openalex_data->>'id', pp.paper_id), '^https://openalex\.org/', '') as work_id,
  pp.added_at
FROM project_papers pp
JOIN papers p ON pp.paper_id = p.id
WHERE p.openalex_data IS NOT NULL
  AND p.openalex_data != '{}'::jsonb
  AND p.openalex_data->>'id' IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM works w
    WHERE w.id = regexp_replace(COALESCE(p.openalex_data->>'id', pp.paper_id), '^https://openalex\.org/', '')
  )
ON CONFLICT (project_id, work_id) DO NOTHING;

-- Migrate interactions to work_interactions
INSERT INTO work_interactions (user_id, work_id, action, created_at)
SELECT
  i.user_id,
  regexp_replace(COALESCE(p.openalex_data->>'id', i.paper_id), '^https://openalex\.org/', '') as work_id,
  i.action,
  i.created_at
FROM interactions i
JOIN papers p ON i.paper_id = p.id
WHERE p.openalex_data IS NOT NULL
  AND p.openalex_data != '{}'::jsonb
  AND p.openalex_data->>'id' IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM works w
    WHERE w.id = regexp_replace(COALESCE(p.openalex_data->>'id', i.paper_id), '^https://openalex\.org/', '')
  )
ON CONFLICT (user_id, work_id) DO UPDATE SET
  action = EXCLUDED.action,
  created_at = EXCLUDED.created_at;

-- Done! Old tables kept until code migration is complete.
