-- Migration 068: Work Tags System
-- Replaces paper_tags with work_tags for the new works-based schema

-- ============================================================================
-- User Tags Table (user's custom tags)
-- ============================================================================

CREATE TABLE IF NOT EXISTS user_work_tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT DEFAULT '#6366f1',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, name)
);

CREATE INDEX idx_user_work_tags_user ON user_work_tags(user_id);

-- ============================================================================
-- Work Tags Junction Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS work_tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  work_id TEXT NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  tag_id UUID NOT NULL REFERENCES user_work_tags(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, work_id, tag_id)
);

CREATE INDEX idx_work_tags_user ON work_tags(user_id);
CREATE INDEX idx_work_tags_work ON work_tags(work_id);
CREATE INDEX idx_work_tags_tag ON work_tags(tag_id);

-- ============================================================================
-- RLS Policies
-- ============================================================================

ALTER TABLE user_work_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_tags ENABLE ROW LEVEL SECURITY;

-- user_work_tags policies
CREATE POLICY "Users can view their own tags"
  ON user_work_tags FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own tags"
  ON user_work_tags FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own tags"
  ON user_work_tags FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own tags"
  ON user_work_tags FOR DELETE
  USING (auth.uid() = user_id);

-- work_tags policies
CREATE POLICY "Users can view their own work tags"
  ON work_tags FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own work tags"
  ON work_tags FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own work tags"
  ON work_tags FOR DELETE
  USING (auth.uid() = user_id);

-- ============================================================================
-- Comments
-- ============================================================================

COMMENT ON TABLE user_work_tags IS 'User-defined tags for organizing works';
COMMENT ON TABLE work_tags IS 'Junction table linking works to user tags';
