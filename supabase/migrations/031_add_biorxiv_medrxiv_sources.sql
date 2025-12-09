-- Migration 031: Add bioRxiv and medRxiv as paper sources
-- Extends papers.source column to support preprint repositories

-- Drop the old constraint
ALTER TABLE papers
  DROP CONSTRAINT IF EXISTS papers_source_check;

-- Add new constraint with bioRxiv and medRxiv
ALTER TABLE papers
  ADD CONSTRAINT papers_source_check
  CHECK (source IN ('arxiv', 'semantic-scholar', 'cvf', 'acm', 'biorxiv', 'medrxiv'));

-- Update comments to reflect new sources
COMMENT ON COLUMN papers.source IS 'Source of the paper: arxiv, semantic-scholar, cvf, acm, biorxiv, medrxiv';

-- Create indexes for bioRxiv and medRxiv queries
CREATE INDEX IF NOT EXISTS papers_source_published_idx ON papers(source, published_at DESC) WHERE source IN ('biorxiv', 'medrxiv');

-- Migration marker
COMMENT ON TABLE papers IS 'Research papers from multiple sources (arXiv, Semantic Scholar, CVF, ACM, bioRxiv, medRxiv)';
