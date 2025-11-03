-- Add cited_papers field to papers table (renamed from 'references' which is a reserved keyword)
ALTER TABLE papers
ADD COLUMN IF NOT EXISTS cited_papers text[] DEFAULT '{}';

-- Create index for cited_papers for faster lookups
CREATE INDEX IF NOT EXISTS papers_cited_papers_idx ON papers USING gin(cited_papers);
