-- Migration: Project Query Cache
-- Description: Add table to cache LLM-generated arXiv queries per project per day

-- Create project_query_cache table
CREATE TABLE IF NOT EXISTS project_query_cache (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  queries TEXT[] NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),

  -- Ensure one cache entry per project per day
  UNIQUE(project_id, date)
);

-- Add indexes for fast lookups
CREATE INDEX idx_project_query_cache_project_date ON project_query_cache(project_id, date);
CREATE INDEX idx_project_query_cache_user ON project_query_cache(user_id);
CREATE INDEX idx_project_query_cache_created_at ON project_query_cache(created_at);

-- Enable RLS
ALTER TABLE project_query_cache ENABLE ROW LEVEL SECURITY;

-- RLS Policies
-- Users can only read/write their own cache entries
CREATE POLICY "Users can view their own query cache"
  ON project_query_cache
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own query cache"
  ON project_query_cache
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own query cache"
  ON project_query_cache
  FOR UPDATE
  USING (auth.uid() = user_id);

-- Clean up old cache entries (older than 7 days) - run periodically
CREATE OR REPLACE FUNCTION cleanup_old_query_cache()
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  DELETE FROM project_query_cache
  WHERE created_at < NOW() - INTERVAL '7 days';
END;
$$;

-- Comment on table
COMMENT ON TABLE project_query_cache IS 'Caches LLM-generated arXiv search queries per project per day for RECOMMENDED feed';
