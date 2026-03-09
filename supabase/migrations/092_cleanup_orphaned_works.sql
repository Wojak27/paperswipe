-- Indexes for efficient orphan detection.
-- work_interactions needs (work_id, action) for the NOT EXISTS check.
-- reading_progress needs (work_id) for the NOT EXISTS check.
-- paper_notes, pdf_annotations, project_works already have work_id indexes.

CREATE INDEX IF NOT EXISTS idx_work_interactions_work_action
  ON work_interactions(work_id, action);

CREATE INDEX IF NOT EXISTS idx_reading_progress_work
  ON reading_progress(work_id);

-- Cleanup function for orphaned works.
-- A work is "orphaned" if no user has ever liked it (hot), bookmarked it,
-- added it to a project, written notes on it, made annotations, or tracked
-- reading progress. Skip-only interactions don't count as engagement.
-- Cascading FK deletes handle all related rows automatically.
-- Processes a single batch per call to stay within function timeouts.

CREATE OR REPLACE FUNCTION cleanup_orphaned_works(batch_size INTEGER DEFAULT 5000)
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  WITH orphaned AS (
    SELECT w.id FROM works w
    WHERE NOT EXISTS (
      SELECT 1 FROM work_interactions wi
      WHERE wi.work_id = w.id AND wi.action IN ('hot', 'bookmark')
    )
    AND NOT EXISTS (SELECT 1 FROM project_works pw WHERE pw.work_id = w.id)
    AND NOT EXISTS (SELECT 1 FROM paper_notes pn WHERE pn.work_id = w.id)
    AND NOT EXISTS (SELECT 1 FROM reading_progress rp WHERE rp.work_id = w.id)
    AND NOT EXISTS (SELECT 1 FROM pdf_annotations pa WHERE pa.work_id = w.id)
    LIMIT batch_size
  )
  DELETE FROM works WHERE id IN (SELECT id FROM orphaned);

  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
