-- Migration 026: Multi-Source Paper Support
-- Adds support for papers from multiple sources (arXiv, Semantic Scholar, CVF, ACM)
-- Includes citation data enrichment

-- Add new columns to papers table for multi-source support
ALTER TABLE papers
  ADD COLUMN IF NOT EXISTS source TEXT DEFAULT 'arxiv',
  ADD COLUMN IF NOT EXISTS venue TEXT,
  ADD COLUMN IF NOT EXISTS year INT,
  ADD COLUMN IF NOT EXISTS citation_count INT,
  ADD COLUMN IF NOT EXISTS reference_count INT,
  ADD COLUMN IF NOT EXISTS influential_citation_count INT,
  ADD COLUMN IF NOT EXISTS semantic_scholar_id TEXT,
  ADD COLUMN IF NOT EXISTS external_ids JSONB,
  ADD COLUMN IF NOT EXISTS open_access_pdf_url TEXT,
  ADD COLUMN IF NOT EXISTS open_access_status TEXT,
  ADD COLUMN IF NOT EXISTS fields_of_study TEXT[],
  ADD COLUMN IF NOT EXISTS publication_types TEXT[];

-- Add comments for documentation
COMMENT ON COLUMN papers.source IS 'Source of the paper: arxiv, semantic-scholar, cvf, acm';
COMMENT ON COLUMN papers.venue IS 'Conference or journal venue (e.g., CVPR, ICCV, ACM CHI)';
COMMENT ON COLUMN papers.year IS 'Publication year (extracted for easier filtering)';
COMMENT ON COLUMN papers.citation_count IS 'Number of citations (from Semantic Scholar)';
COMMENT ON COLUMN papers.reference_count IS 'Number of references (from Semantic Scholar)';
COMMENT ON COLUMN papers.influential_citation_count IS 'Influential citation count (from Semantic Scholar)';
COMMENT ON COLUMN papers.semantic_scholar_id IS 'Semantic Scholar paper ID for cross-referencing';
COMMENT ON COLUMN papers.external_ids IS 'External IDs in JSONB format: {"DOI": "...", "ACL": "...", "PubMed": "..."}';
COMMENT ON COLUMN papers.open_access_pdf_url IS 'Direct PDF URL from Semantic Scholar open access';
COMMENT ON COLUMN papers.open_access_status IS 'Open access status: GOLD, GREEN, BRONZE, CLOSED';
COMMENT ON COLUMN papers.fields_of_study IS 'Fields of study from Semantic Scholar';
COMMENT ON COLUMN papers.publication_types IS 'Publication types: Conference, JournalArticle, etc.';

-- Create indexes for efficient querying
CREATE INDEX IF NOT EXISTS papers_source_idx ON papers(source);
CREATE INDEX IF NOT EXISTS papers_venue_idx ON papers(venue) WHERE venue IS NOT NULL;
CREATE INDEX IF NOT EXISTS papers_year_idx ON papers(year) WHERE year IS NOT NULL;
CREATE INDEX IF NOT EXISTS papers_citation_count_idx ON papers(citation_count DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS papers_semantic_scholar_id_idx ON papers(semantic_scholar_id) WHERE semantic_scholar_id IS NOT NULL;

-- Create composite index for common queries (source + venue + year)
CREATE INDEX IF NOT EXISTS papers_source_venue_year_idx ON papers(source, venue, year) WHERE venue IS NOT NULL AND year IS NOT NULL;

-- Create GIN index for external_ids JSONB searches
CREATE INDEX IF NOT EXISTS papers_external_ids_idx ON papers USING GIN (external_ids);

-- Create GIN index for fields_of_study array searches
CREATE INDEX IF NOT EXISTS papers_fields_of_study_idx ON papers USING GIN (fields_of_study);

-- Update existing arXiv papers to have source='arxiv' if not already set
UPDATE papers
SET source = 'arxiv'
WHERE source IS NULL OR source = '';

-- Extract year from published_at for existing papers
UPDATE papers
SET year = EXTRACT(YEAR FROM published_at::timestamp)
WHERE year IS NULL AND published_at IS NOT NULL;

-- Add check constraint for source values
ALTER TABLE papers
  ADD CONSTRAINT papers_source_check
  CHECK (source IN ('arxiv', 'semantic-scholar', 'cvf', 'acm'));

-- Add check constraint for open_access_status values
ALTER TABLE papers
  ADD CONSTRAINT papers_open_access_status_check
  CHECK (open_access_status IS NULL OR open_access_status IN ('GOLD', 'GREEN', 'BRONZE', 'CLOSED'));

-- Create a view for papers with enriched metadata
CREATE OR REPLACE VIEW papers_enriched AS
SELECT
  p.*,
  COALESCE(p.citation_count, 0) as citation_count_safe,
  COALESCE(p.reference_count, 0) as reference_count_safe,
  CASE
    WHEN p.citation_count IS NOT NULL THEN true
    ELSE false
  END as has_citation_data,
  CASE
    WHEN p.open_access_pdf_url IS NOT NULL THEN true
    WHEN p.pdf_url IS NOT NULL THEN true
    ELSE false
  END as has_pdf
FROM papers p;

COMMENT ON VIEW papers_enriched IS 'Papers with safe defaults and computed flags for citation data and PDF availability';

-- Grant appropriate permissions
GRANT SELECT ON papers_enriched TO authenticated, anon;
