-- Faster cleanup function for orphaned works.
-- Instead of scanning ALL works with NOT EXISTS, we use LEFT JOINs
-- and only consider works older than 7 days (give new papers time to be seen).
-- Also uses a smaller batch with explicit ORDER to avoid full table scans.

CREATE OR REPLACE FUNCTION cleanup_orphaned_works(batch_size INTEGER DEFAULT 5000)
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM works
  WHERE id IN (
    SELECT w.id
    FROM works w
    LEFT JOIN work_interactions wi
      ON wi.work_id = w.id AND wi.action IN ('hot', 'bookmark')
    LEFT JOIN project_works pw ON pw.work_id = w.id
    LEFT JOIN paper_notes pn ON pn.work_id = w.id
    LEFT JOIN reading_progress rp ON rp.work_id = w.id
    LEFT JOIN pdf_annotations pa ON pa.work_id = w.id
    WHERE wi.work_id IS NULL
      AND pw.work_id IS NULL
      AND pn.work_id IS NULL
      AND rp.work_id IS NULL
      AND pa.work_id IS NULL
      AND w.created_at < NOW() - INTERVAL '7 days'
    ORDER BY w.created_at ASC
    LIMIT batch_size
  );

  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
