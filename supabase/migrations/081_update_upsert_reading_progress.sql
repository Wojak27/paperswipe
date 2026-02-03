-- Update function: use auth.uid() instead of p_user_id parameter
-- This eliminates the getUser() round-trip from the API route
DROP FUNCTION IF EXISTS upsert_reading_progress(UUID, TEXT, INT, INT);

CREATE OR REPLACE FUNCTION upsert_reading_progress(
  p_work_id TEXT,
  p_current_page INT,
  p_total_pages INT
) RETURNS VOID AS $$
DECLARE
  v_user_id UUID := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  INSERT INTO reading_progress (user_id, work_id, max_page_reached, current_page, total_pages, updated_at)
  VALUES (v_user_id, p_work_id, p_current_page, p_current_page, p_total_pages, NOW())
  ON CONFLICT (user_id, work_id)
  DO UPDATE SET
    max_page_reached = GREATEST(reading_progress.max_page_reached, EXCLUDED.max_page_reached),
    current_page = EXCLUDED.current_page,
    total_pages = EXCLUDED.total_pages,
    updated_at = NOW();
END;
$$ LANGUAGE plpgsql SECURITY INVOKER;
