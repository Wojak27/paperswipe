-- Migration 030: Add markdown note-taking for projects
-- Allows users to create notes for each project with tier-based limits

CREATE TABLE IF NOT EXISTS project_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  content TEXT DEFAULT '', -- Markdown content
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for efficient queries
CREATE INDEX IF NOT EXISTS idx_project_notes_project_id ON project_notes(project_id);
CREATE INDEX IF NOT EXISTS idx_project_notes_user_id ON project_notes(user_id);
CREATE INDEX IF NOT EXISTS idx_project_notes_created_at ON project_notes(created_at DESC);

-- Enable RLS
ALTER TABLE project_notes ENABLE ROW LEVEL SECURITY;

-- Users can only view/edit their own notes
CREATE POLICY "Users can view their own project notes"
  ON project_notes FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "Users can create notes for their projects"
  ON project_notes FOR INSERT
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can update their own notes"
  ON project_notes FOR UPDATE
  USING (user_id = auth.uid());

CREATE POLICY "Users can delete their own notes"
  ON project_notes FOR DELETE
  USING (user_id = auth.uid());

-- Function to enforce free tier limit (1 note per project)
CREATE OR REPLACE FUNCTION enforce_project_notes_limit()
RETURNS TRIGGER AS $$
DECLARE
  user_tier TEXT;
  note_count INTEGER;
BEGIN
  -- Get user's subscription tier
  SELECT subscription_tier INTO user_tier
  FROM profiles
  WHERE user_id = NEW.user_id;

  -- Free users: max 1 note per project
  IF user_tier = 'free' THEN
    SELECT COUNT(*) INTO note_count
    FROM project_notes
    WHERE project_id = NEW.project_id AND user_id = NEW.user_id;

    IF note_count >= 1 THEN
      RAISE EXCEPTION 'Free users can only create 1 note per project. Upgrade to Pro for unlimited notes.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to enforce limit on insert
CREATE TRIGGER enforce_notes_limit_on_insert
  BEFORE INSERT ON project_notes
  FOR EACH ROW
  EXECUTE FUNCTION enforce_project_notes_limit();

-- Update trigger to set updated_at timestamp
CREATE OR REPLACE FUNCTION update_project_notes_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_project_notes_timestamp
  BEFORE UPDATE ON project_notes
  FOR EACH ROW
  EXECUTE FUNCTION update_project_notes_timestamp();

-- Comments for documentation
COMMENT ON TABLE project_notes IS 'Markdown notes for projects with tier-based limits (free: 1/project, pro: unlimited)';
COMMENT ON COLUMN project_notes.title IS 'Note title (e.g., "Research Notes", "Methodology")';
COMMENT ON COLUMN project_notes.content IS 'Markdown-formatted note content';
