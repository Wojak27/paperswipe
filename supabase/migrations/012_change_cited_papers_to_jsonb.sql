-- Change cited_papers from text[] to jsonb to support structured citation metadata
-- This allows us to store {id, title} objects instead of just strings

-- Drop the old GIN index on text[] column
DROP INDEX IF EXISTS papers_cited_papers_idx;

-- Step 1: Add a temporary jsonb column
ALTER TABLE papers ADD COLUMN cited_papers_jsonb jsonb;

-- Step 2: Migrate data from text[] to jsonb
-- For each text element in the array:
--   - If it's a stringified JSON object (starts with '{'), parse it
--   - Otherwise, wrap it as {id: string}
UPDATE papers
SET cited_papers_jsonb = (
  CASE
    WHEN cited_papers IS NULL OR cited_papers = '{}' THEN '[]'::jsonb
    ELSE (
      SELECT jsonb_agg(
        CASE
          -- If element starts with '{', try to parse it as JSON
          WHEN elem::text LIKE '{%' THEN elem::text::jsonb
          -- Otherwise, wrap simple string as {id: string}
          ELSE jsonb_build_object('id', elem::text)
        END
      )
      FROM unnest(cited_papers) AS elem
      WHERE elem IS NOT NULL AND elem != ''
    )
  END
);

-- Step 3: Drop the old text[] column
ALTER TABLE papers DROP COLUMN cited_papers;

-- Step 4: Rename the new jsonb column to cited_papers
ALTER TABLE papers RENAME COLUMN cited_papers_jsonb TO cited_papers;

-- Step 5: Set default to empty JSON array
ALTER TABLE papers
ALTER COLUMN cited_papers SET DEFAULT '[]'::jsonb;

-- Step 6: Set NOT NULL constraint if desired (optional)
-- ALTER TABLE papers ALTER COLUMN cited_papers SET NOT NULL;

-- Step 7: Create GIN index for jsonb for faster lookups
CREATE INDEX papers_cited_papers_jsonb_idx ON papers USING gin(cited_papers);

-- Step 8: Add a comment explaining the structure
COMMENT ON COLUMN papers.cited_papers IS 'Array of citation metadata objects: [{id: string, title?: string}]';
