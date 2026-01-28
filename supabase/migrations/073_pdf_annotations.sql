-- PDF Annotations table
-- Stores user annotations for PDF documents (highlights, drawings, text notes, shapes)

CREATE TABLE pdf_annotations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  work_id TEXT NOT NULL,
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  annotation_data JSONB NOT NULL,
  page_number INTEGER,
  annotation_type TEXT NOT NULL, -- 'highlight', 'ink', 'freeText', 'square', 'circle', 'underline', 'strikeout'
  is_shared BOOLEAN DEFAULT FALSE, -- For future sharing feature
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for efficient queries
CREATE INDEX idx_pdf_annotations_user_work ON pdf_annotations(user_id, work_id);
CREATE INDEX idx_pdf_annotations_project ON pdf_annotations(project_id, work_id) WHERE is_shared = TRUE;
CREATE INDEX idx_pdf_annotations_page ON pdf_annotations(work_id, page_number);

-- Row Level Security
ALTER TABLE pdf_annotations ENABLE ROW LEVEL SECURITY;

-- Users can only see their own annotations (or shared annotations in their projects)
CREATE POLICY "Users can view own annotations" ON pdf_annotations
  FOR SELECT
  USING (
    auth.uid() = user_id
    OR (
      is_shared = TRUE
      AND project_id IN (
        SELECT id FROM projects WHERE user_id = auth.uid()
      )
    )
  );

-- Users can only insert their own annotations
CREATE POLICY "Users can insert own annotations" ON pdf_annotations
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Users can only update their own annotations
CREATE POLICY "Users can update own annotations" ON pdf_annotations
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Users can only delete their own annotations
CREATE POLICY "Users can delete own annotations" ON pdf_annotations
  FOR DELETE
  USING (auth.uid() = user_id);

-- Trigger to update updated_at
CREATE OR REPLACE FUNCTION update_pdf_annotations_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER pdf_annotations_updated_at
  BEFORE UPDATE ON pdf_annotations
  FOR EACH ROW
  EXECUTE FUNCTION update_pdf_annotations_updated_at();
