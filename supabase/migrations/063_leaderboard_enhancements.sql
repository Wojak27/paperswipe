-- Migration 063: Leaderboard Enhancements
-- Adds time-bucketed stats, author leaderboard, and category support

-- ============================================================================
-- PART 1: Extend work_stats with missing and new columns
-- ============================================================================

-- Add missing columns that the cron job expects but weren't in original schema
ALTER TABLE work_stats ADD COLUMN IF NOT EXISTS popularity_score REAL DEFAULT 0;
ALTER TABLE work_stats ADD COLUMN IF NOT EXISTS last_hot_at TIMESTAMPTZ;
ALTER TABLE work_stats ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- Add time-bucketed stats columns
ALTER TABLE work_stats ADD COLUMN IF NOT EXISTS weekly_hot_count INTEGER DEFAULT 0;
ALTER TABLE work_stats ADD COLUMN IF NOT EXISTS weekly_bookmark_count INTEGER DEFAULT 0;
ALTER TABLE work_stats ADD COLUMN IF NOT EXISTS weekly_skip_count INTEGER DEFAULT 0;
ALTER TABLE work_stats ADD COLUMN IF NOT EXISTS monthly_hot_count INTEGER DEFAULT 0;
ALTER TABLE work_stats ADD COLUMN IF NOT EXISTS monthly_bookmark_count INTEGER DEFAULT 0;
ALTER TABLE work_stats ADD COLUMN IF NOT EXISTS monthly_skip_count INTEGER DEFAULT 0;

-- Previous week positive count for "rising" detection
ALTER TABLE work_stats ADD COLUMN IF NOT EXISTS prev_week_positive_count INTEGER DEFAULT 0;

-- Primary field for category filtering (denormalized from work_topics -> topics -> subfields -> fields)
ALTER TABLE work_stats ADD COLUMN IF NOT EXISTS primary_field_id TEXT REFERENCES fields(id);

-- ============================================================================
-- PART 2: Author leaderboard stats table
-- ============================================================================

CREATE TABLE IF NOT EXISTS author_leaderboard_stats (
  author_id TEXT PRIMARY KEY REFERENCES authors(id) ON DELETE CASCADE,
  display_name TEXT,
  total_saves INTEGER DEFAULT 0,        -- Total hot+bookmark across all papers
  total_papers_saved INTEGER DEFAULT 0, -- Count of distinct papers with saves
  weekly_saves INTEGER DEFAULT 0,
  monthly_saves INTEGER DEFAULT 0,
  last_calculated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- PART 3: Indexes for leaderboard queries
-- ============================================================================

-- work_stats indexes
CREATE INDEX IF NOT EXISTS idx_work_stats_popularity ON work_stats(popularity_score DESC);
CREATE INDEX IF NOT EXISTS idx_work_stats_hot_count ON work_stats(hot_count DESC);
CREATE INDEX IF NOT EXISTS idx_work_stats_bookmark_count ON work_stats(bookmark_count DESC);
CREATE INDEX IF NOT EXISTS idx_work_stats_last_hot ON work_stats(last_hot_at DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS idx_work_stats_primary_field ON work_stats(primary_field_id);
CREATE INDEX IF NOT EXISTS idx_work_stats_weekly_positive ON work_stats((weekly_hot_count + weekly_bookmark_count) DESC);
CREATE INDEX IF NOT EXISTS idx_work_stats_monthly_positive ON work_stats((monthly_hot_count + monthly_bookmark_count) DESC);

-- author_leaderboard_stats indexes
CREATE INDEX IF NOT EXISTS idx_author_leaderboard_total_saves ON author_leaderboard_stats(total_saves DESC);
CREATE INDEX IF NOT EXISTS idx_author_leaderboard_weekly ON author_leaderboard_stats(weekly_saves DESC);
CREATE INDEX IF NOT EXISTS idx_author_leaderboard_monthly ON author_leaderboard_stats(monthly_saves DESC);

-- ============================================================================
-- PART 4: RLS policies
-- ============================================================================

-- author_leaderboard_stats should be publicly readable
ALTER TABLE author_leaderboard_stats ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read access to author_leaderboard_stats" ON author_leaderboard_stats;
CREATE POLICY "Public read access to author_leaderboard_stats"
  ON author_leaderboard_stats FOR SELECT
  USING (true);

-- ============================================================================
-- PART 5: Comments
-- ============================================================================

COMMENT ON COLUMN work_stats.weekly_hot_count IS 'Hot count from the last 7 days';
COMMENT ON COLUMN work_stats.weekly_bookmark_count IS 'Bookmark count from the last 7 days';
COMMENT ON COLUMN work_stats.monthly_hot_count IS 'Hot count from the last 30 days';
COMMENT ON COLUMN work_stats.monthly_bookmark_count IS 'Bookmark count from the last 30 days';
COMMENT ON COLUMN work_stats.prev_week_positive_count IS 'Positive count (hot+bookmark) from 7-14 days ago, for rising detection';
COMMENT ON COLUMN work_stats.primary_field_id IS 'Denormalized field ID for category filtering';

COMMENT ON TABLE author_leaderboard_stats IS 'Pre-aggregated author stats for leaderboard';
COMMENT ON COLUMN author_leaderboard_stats.total_saves IS 'Total hot+bookmark count across all papers';
COMMENT ON COLUMN author_leaderboard_stats.total_papers_saved IS 'Number of distinct papers with at least one save';
