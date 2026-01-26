-- Table for storing approved/verified PDF sources for works
-- When a user tests a PDF source and it works, they can approve it
-- Other users viewing the same work will then auto-load the approved source
CREATE TABLE IF NOT EXISTS approved_pdf_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  work_id TEXT NOT NULL,
  pdf_url TEXT NOT NULL,
  source_name TEXT,                      -- e.g., "arXiv", "PubMed Central"
  approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ DEFAULT NOW(),
  -- Ensure unique work_id + pdf_url combination
  UNIQUE(work_id, pdf_url)
);

-- Index for fast lookups by work_id
CREATE INDEX IF NOT EXISTS idx_approved_pdf_sources_work_id ON approved_pdf_sources(work_id);

-- RLS Policies
ALTER TABLE approved_pdf_sources ENABLE ROW LEVEL SECURITY;

-- Anyone can read approved sources (they're shared across all users)
CREATE POLICY "approved_pdf_sources_public_read" ON approved_pdf_sources
  FOR SELECT USING (true);

-- Authenticated users can insert new approved sources
CREATE POLICY "approved_pdf_sources_auth_insert" ON approved_pdf_sources
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');

-- Users can delete sources they approved (optional, for cleanup)
CREATE POLICY "approved_pdf_sources_own_delete" ON approved_pdf_sources
  FOR DELETE USING (auth.uid() = approved_by);
