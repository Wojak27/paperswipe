-- Add error tracking for citation extraction
ALTER TABLE papers
ADD COLUMN IF NOT EXISTS citation_extraction_error text,
ADD COLUMN IF NOT EXISTS citation_extraction_attempts int DEFAULT 0;

-- Create index for finding papers that need retry
CREATE INDEX IF NOT EXISTS papers_citation_errors_idx
ON papers(citations_extracted_at, citation_extraction_error)
WHERE citation_extraction_error IS NOT NULL;

-- Create index for finding papers with failed extractions
CREATE INDEX IF NOT EXISTS papers_citation_attempts_idx
ON papers(citation_extraction_attempts)
WHERE citation_extraction_attempts > 0;
