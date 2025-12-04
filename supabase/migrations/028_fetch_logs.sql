-- Migration 028: Add fetch logs tracking for admin panel
-- Tracks paper fetching sessions, cron jobs, and their outcomes

CREATE TABLE IF NOT EXISTS fetch_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_type TEXT NOT NULL, -- 'ingest', 'embeddings', 'citations', 'slates', etc.
  status TEXT NOT NULL CHECK (status IN ('pending', 'running', 'success', 'error')),
  started_at TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  papers_processed INTEGER DEFAULT 0,
  papers_created INTEGER DEFAULT 0,
  papers_updated INTEGER DEFAULT 0,
  papers_skipped INTEGER DEFAULT 0,
  error_message TEXT,
  details JSONB, -- Additional metadata like API calls made, rate limits, etc.
  duration_seconds INTEGER, -- Calculated via trigger when job completes
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fetch_logs_job_type ON fetch_logs(job_type);
CREATE INDEX IF NOT EXISTS idx_fetch_logs_status ON fetch_logs(status);
CREATE INDEX IF NOT EXISTS idx_fetch_logs_created_at ON fetch_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_fetch_logs_recent ON fetch_logs(job_type, created_at DESC);

COMMENT ON TABLE fetch_logs IS 'Tracks all paper fetching jobs, embeddings, and background tasks';
COMMENT ON COLUMN fetch_logs.job_type IS 'Type of job: ingest, embeddings, citations, slates, stats, alerts';
COMMENT ON COLUMN fetch_logs.status IS 'Current status: pending, running, success, error';
COMMENT ON COLUMN fetch_logs.papers_processed IS 'Total papers examined in this job';
COMMENT ON COLUMN fetch_logs.papers_created IS 'New papers added in this job';
COMMENT ON COLUMN fetch_logs.papers_updated IS 'Existing papers updated in this job';
COMMENT ON COLUMN fetch_logs.details IS 'Additional metadata: API calls, rate limits, cache hits, etc.';
COMMENT ON COLUMN fetch_logs.duration_seconds IS 'Auto-calculated job duration';

-- Enable RLS
ALTER TABLE fetch_logs ENABLE ROW LEVEL SECURITY;

-- Admins can view fetch logs
CREATE POLICY "Admins can view fetch logs"
  ON fetch_logs FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM profiles
    WHERE user_id = auth.uid() AND role = 'admin'
  ));

-- System can create logs
CREATE POLICY "System can create logs"
  ON fetch_logs FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

-- System can update logs
CREATE POLICY "System can update logs"
  ON fetch_logs FOR UPDATE
  USING (auth.uid() IS NOT NULL);

-- Create function to update completed_at and duration_seconds when status changes to success/error
CREATE OR REPLACE FUNCTION update_fetch_log_completion()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status IN ('success', 'error') AND OLD.status != NEW.status THEN
    NEW.completed_at = NOW();
    NEW.duration_seconds = EXTRACT(epoch FROM (NOW() - NEW.started_at))::INTEGER;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_fetch_log_completion_trigger ON fetch_logs;
CREATE TRIGGER update_fetch_log_completion_trigger
  BEFORE UPDATE ON fetch_logs
  FOR EACH ROW
  EXECUTE FUNCTION update_fetch_log_completion();

-- Migration marker
COMMENT ON EXTENSION vector IS 'Migration 028 completed: Fetch logs table for admin monitoring';
