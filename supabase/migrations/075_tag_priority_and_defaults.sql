-- Migration 075: Tag Priority, Default Flag, and Limit
-- Adds priority ordering, default tag protection, and per-user tag limit

-- Add priority column for drag-to-reorder
ALTER TABLE user_work_tags
ADD COLUMN IF NOT EXISTS priority INTEGER NOT NULL DEFAULT 0;

-- Add is_default flag to protect system tags from deletion
ALTER TABLE user_work_tags
ADD COLUMN IF NOT EXISTS is_default BOOLEAN NOT NULL DEFAULT FALSE;

-- Trigger to silently limit tags to 100 per user
CREATE OR REPLACE FUNCTION check_work_tag_limit()
RETURNS TRIGGER AS $$
BEGIN
  IF (SELECT COUNT(*) FROM user_work_tags WHERE user_id = NEW.user_id) >= 100 THEN
    RETURN NULL;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER enforce_work_tag_limit
  BEFORE INSERT ON user_work_tags
  FOR EACH ROW
  EXECUTE FUNCTION check_work_tag_limit();
