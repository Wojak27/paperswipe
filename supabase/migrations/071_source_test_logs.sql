-- Table for logging PDF source test results
-- Tracks when users test sources and whether they work
-- Helps identify broken sources and track reliability
CREATE TABLE IF NOT EXISTS source_test_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  work_id TEXT NOT NULL,
  pdf_url TEXT NOT NULL,
  source_name TEXT,                        -- e.g., "arXiv", "PubMed Central"
  tested_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  success BOOLEAN NOT NULL,
  error_message TEXT,                      -- Optional error details for failed tests
  tested_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for fast lookups by work_id
CREATE INDEX IF NOT EXISTS idx_source_test_logs_work_id ON source_test_logs(work_id);

-- Index for finding recent tests
CREATE INDEX IF NOT EXISTS idx_source_test_logs_tested_at ON source_test_logs(tested_at DESC);

-- RLS Policies
ALTER TABLE source_test_logs ENABLE ROW LEVEL SECURITY;

-- Anyone can read test logs (for displaying reliability info)
CREATE POLICY "source_test_logs_public_read" ON source_test_logs
  FOR SELECT USING (true);

-- Authenticated users can insert test logs
CREATE POLICY "source_test_logs_auth_insert" ON source_test_logs
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');

-- Add approval_count view/function for approved sources
-- This counts how many users have approved a source
CREATE OR REPLACE VIEW approved_sources_with_counts AS
SELECT
  aps.*,
  (SELECT COUNT(*) FROM source_test_logs stl
   WHERE stl.work_id = aps.work_id
   AND stl.pdf_url = aps.pdf_url
   AND stl.success = true) as success_count,
  (SELECT COUNT(*) FROM source_test_logs stl
   WHERE stl.work_id = aps.work_id
   AND stl.pdf_url = aps.pdf_url
   AND stl.success = false) as fail_count
FROM approved_pdf_sources aps;
