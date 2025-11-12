-- ============================================================================
-- Migration: Tagging System with Default Tags, User Tags, and Categories
-- ============================================================================
-- This migration creates a comprehensive tagging system where:
-- 1. Admins can manage system-wide default tags
-- 2. Users get copies of default tags they can customize
-- 3. Users can create their own custom tags
-- 4. Paper categories from arXiv are automatically converted to tags
-- 5. Tags can be assigned to papers by users
-- ============================================================================

-- ============================================================================
-- 1. DEFAULT TAGS TABLE (System-wide, Admin-managed)
-- ============================================================================
CREATE TABLE IF NOT EXISTS default_tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  color TEXT NOT NULL DEFAULT '#6B7280', -- hex color code
  description TEXT,
  sort_order INTEGER DEFAULT 0,
  is_active BOOLEAN DEFAULT true,
  tag_type TEXT NOT NULL DEFAULT 'label' CHECK (tag_type IN ('label', 'category')),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Index for active tags query
CREATE INDEX idx_default_tags_active ON default_tags(is_active, sort_order);
CREATE INDEX idx_default_tags_type ON default_tags(tag_type);

-- ============================================================================
-- 2. USER TAGS TABLE (User-owned tags, including customized defaults)
-- ============================================================================
CREATE TABLE IF NOT EXISTS user_tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#6B7280',
  tag_type TEXT NOT NULL DEFAULT 'custom' CHECK (tag_type IN ('custom', 'default', 'category')),
  default_tag_id UUID REFERENCES default_tags(id) ON DELETE SET NULL, -- if this is a user's copy of a default tag
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),

  -- User can't have duplicate tag names
  UNIQUE(user_id, name),

  -- If tag_type is 'default', must have default_tag_id
  CHECK (
    (tag_type = 'default' AND default_tag_id IS NOT NULL) OR
    (tag_type != 'default')
  )
);

-- Indexes for performance
CREATE INDEX idx_user_tags_user ON user_tags(user_id);
CREATE INDEX idx_user_tags_type ON user_tags(user_id, tag_type);
CREATE INDEX idx_user_tags_default_ref ON user_tags(default_tag_id) WHERE default_tag_id IS NOT NULL;

-- ============================================================================
-- 3. PAPER TAGS TABLE (Junction table: which tags are on which papers)
-- ============================================================================
CREATE TABLE IF NOT EXISTS paper_tags (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  paper_id TEXT NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
  tag_id UUID NOT NULL REFERENCES user_tags(id) ON DELETE CASCADE,
  added_at TIMESTAMPTZ DEFAULT now(),

  PRIMARY KEY (user_id, paper_id, tag_id)
);

-- Indexes for common queries
CREATE INDEX idx_paper_tags_user_paper ON paper_tags(user_id, paper_id);
CREATE INDEX idx_paper_tags_user_tag ON paper_tags(user_id, tag_id);
CREATE INDEX idx_paper_tags_paper ON paper_tags(paper_id);

-- ============================================================================
-- 4. ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

-- Enable RLS on all tables
ALTER TABLE default_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE paper_tags ENABLE ROW LEVEL SECURITY;

-- Default Tags: Everyone can read active tags, only admins can modify
CREATE POLICY "Anyone can view active default tags"
  ON default_tags FOR SELECT
  USING (is_active = true);

CREATE POLICY "Admins can manage default tags"
  ON default_tags FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.user_id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

-- User Tags: Users can only see and manage their own tags
CREATE POLICY "Users can view own tags"
  ON user_tags FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create own tags"
  ON user_tags FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own tags"
  ON user_tags FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own custom tags"
  ON user_tags FOR DELETE
  USING (auth.uid() = user_id AND tag_type = 'custom');

-- Paper Tags: Users manage tags on their papers
CREATE POLICY "Users can view own paper tags"
  ON paper_tags FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can add tags to papers"
  ON paper_tags FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can remove tags from papers"
  ON paper_tags FOR DELETE
  USING (auth.uid() = user_id);

-- ============================================================================
-- 5. FUNCTIONS & TRIGGERS
-- ============================================================================

-- Function: Update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger: Auto-update updated_at on default_tags
CREATE TRIGGER update_default_tags_updated_at
  BEFORE UPDATE ON default_tags
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Trigger: Auto-update updated_at on user_tags
CREATE TRIGGER update_user_tags_updated_at
  BEFORE UPDATE ON user_tags
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Function: Initialize user tags with defaults when user first accesses tags
CREATE OR REPLACE FUNCTION initialize_user_default_tags(p_user_id UUID)
RETURNS void AS $$
BEGIN
  -- Copy all active default tags to user's tags (if not already copied)
  INSERT INTO user_tags (user_id, name, color, tag_type, default_tag_id)
  SELECT
    p_user_id,
    dt.name,
    dt.color,
    'default'::TEXT,
    dt.id
  FROM default_tags dt
  WHERE dt.is_active = true
    AND dt.tag_type = 'label' -- Only copy label defaults, not categories
    AND NOT EXISTS (
      SELECT 1 FROM user_tags ut
      WHERE ut.user_id = p_user_id
        AND ut.default_tag_id = dt.id
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function: Auto-create category tags when paper categories are saved
CREATE OR REPLACE FUNCTION ensure_category_tags_for_paper(
  p_user_id UUID,
  p_paper_id TEXT
)
RETURNS void AS $$
DECLARE
  v_category TEXT;
  v_tag_id UUID;
BEGIN
  -- Get paper categories
  FOR v_category IN
    SELECT UNNEST(categories) FROM papers WHERE id = p_paper_id
  LOOP
    -- Check if user already has this category as a tag
    SELECT id INTO v_tag_id
    FROM user_tags
    WHERE user_id = p_user_id
      AND name = v_category
      AND tag_type = 'category';

    -- If not, create it
    IF v_tag_id IS NULL THEN
      INSERT INTO user_tags (user_id, name, color, tag_type)
      VALUES (p_user_id, v_category, '#8B5CF6', 'category')
      RETURNING id INTO v_tag_id;
    END IF;

    -- Add this category tag to the paper (if not already added)
    INSERT INTO paper_tags (user_id, paper_id, tag_id)
    VALUES (p_user_id, p_paper_id, v_tag_id)
    ON CONFLICT (user_id, paper_id, tag_id) DO NOTHING;
  END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- 6. SEED DEFAULT TAGS
-- ============================================================================

INSERT INTO default_tags (name, color, description, sort_order, tag_type) VALUES
  ('Interesting', '#3B82F6', 'Papers that caught your attention', 1, 'label'),
  ('Relevant', '#10B981', 'Papers relevant to your research', 2, 'label'),
  ('To Read', '#F59E0B', 'Papers to read in detail later', 3, 'label'),
  ('Important', '#EF4444', 'Critical papers for your work', 4, 'label'),
  ('Follow Up', '#8B5CF6', 'Papers requiring follow-up action', 5, 'label')
ON CONFLICT (name) DO NOTHING;

-- ============================================================================
-- 7. GRANTS (Ensure functions can be called by authenticated users)
-- ============================================================================

GRANT EXECUTE ON FUNCTION initialize_user_default_tags(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION ensure_category_tags_for_paper(UUID, TEXT) TO authenticated;

-- ============================================================================
-- Migration Complete
-- ============================================================================
