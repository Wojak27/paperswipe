-- Add citation_source column to track how citations were extracted
ALTER TABLE papers
ADD COLUMN IF NOT EXISTS citation_source text;

-- Add comment to explain the column
COMMENT ON COLUMN papers.citation_source IS 'Source of citation extraction: semantic_scholar, llm, or manual';

-- Create index for finding papers by extraction source
CREATE INDEX IF NOT EXISTS papers_citation_source_idx
ON papers(citation_source)
WHERE citation_source IS NOT NULL;

-- Optional: Add check constraint to ensure valid values
-- (Note: This will only apply to new inserts/updates, not existing data)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'citation_source_valid_values'
  ) THEN
    ALTER TABLE papers
    ADD CONSTRAINT citation_source_valid_values
    CHECK (citation_source IS NULL OR citation_source IN ('semantic_scholar', 'llm', 'manual'));
  END IF;
END $$;
