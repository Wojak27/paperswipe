-- Migration: 072_paper_notes.sql
-- Description: Add paper-specific notes table for users to take notes on individual papers within projects

-- Create paper_notes table
CREATE TABLE IF NOT EXISTS paper_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  work_id TEXT NOT NULL,
  content TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, project_id, work_id)
);

-- Create indexes for efficient lookups
CREATE INDEX IF NOT EXISTS idx_paper_notes_user_project ON paper_notes(user_id, project_id);
CREATE INDEX IF NOT EXISTS idx_paper_notes_lookup ON paper_notes(user_id, project_id, work_id);
CREATE INDEX IF NOT EXISTS idx_paper_notes_work ON paper_notes(work_id);

-- Enable Row Level Security
ALTER TABLE paper_notes ENABLE ROW LEVEL SECURITY;

-- RLS Policies: Users can only access their own notes
CREATE POLICY "Users can view their own paper notes"
  ON paper_notes FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own paper notes"
  ON paper_notes FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own paper notes"
  ON paper_notes FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own paper notes"
  ON paper_notes FOR DELETE
  USING (auth.uid() = user_id);

-- Create trigger for updated_at timestamp
CREATE OR REPLACE FUNCTION update_paper_notes_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER paper_notes_updated_at
  BEFORE UPDATE ON paper_notes
  FOR EACH ROW
  EXECUTE FUNCTION update_paper_notes_updated_at();
