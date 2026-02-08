-- Change cited_papers from text[] to jsonb to support structured citation metadata
-- This allows us to store {id, title} objects instead of just strings

-- Drop the old GIN index on text[] column (if exists)
DROP INDEX IF EXISTS papers_cited_papers_idx;

-- Check if cited_papers column exists and what type it is
DO $$
DECLARE
  col_exists boolean;
  col_type text;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'papers' AND column_name = 'cited_papers'
  ) INTO col_exists;

  IF col_exists THEN
    SELECT data_type INTO col_type
    FROM information_schema.columns
    WHERE table_name = 'papers' AND column_name = 'cited_papers';

    IF col_type = 'ARRAY' THEN
      -- Migrate from text[] to jsonb
      ALTER TABLE papers ADD COLUMN IF NOT EXISTS cited_papers_jsonb jsonb;

      UPDATE papers
      SET cited_papers_jsonb = (
        CASE
          WHEN cited_papers IS NULL OR cited_papers = '{}' THEN '[]'::jsonb
          ELSE (
            SELECT jsonb_agg(
              CASE
                WHEN elem::text LIKE '{%' THEN elem::text::jsonb
                ELSE jsonb_build_object('id', elem::text)
              END
            )
            FROM unnest(cited_papers) AS elem
            WHERE elem IS NOT NULL AND elem != ''
          )
        END
      );

      ALTER TABLE papers DROP COLUMN cited_papers;
      ALTER TABLE papers RENAME COLUMN cited_papers_jsonb TO cited_papers;
    END IF;
  ELSE
    -- Column doesn't exist, create it as jsonb directly
    ALTER TABLE papers ADD COLUMN cited_papers jsonb DEFAULT '[]'::jsonb;
  END IF;
END $$;

-- Ensure the column has the correct default
ALTER TABLE papers ALTER COLUMN cited_papers SET DEFAULT '[]'::jsonb;

-- Create GIN index for jsonb for faster lookups
CREATE INDEX IF NOT EXISTS papers_cited_papers_jsonb_idx ON papers USING gin(cited_papers);

-- Add a comment explaining the structure
COMMENT ON COLUMN papers.cited_papers IS 'Array of citation metadata objects: [{id: string, title?: string}]';
