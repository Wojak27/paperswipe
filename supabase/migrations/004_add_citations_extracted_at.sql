-- Add citations_extracted_at timestamp to track when citations were extracted
ALTER TABLE papers
ADD COLUMN IF NOT EXISTS citations_extracted_at timestamptz;

-- Create index for efficient lookups of papers needing citation extraction
CREATE INDEX IF NOT EXISTS papers_citations_extracted_at_idx ON papers(citations_extracted_at)
WHERE citations_extracted_at IS NULL;
