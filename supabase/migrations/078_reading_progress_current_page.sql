ALTER TABLE reading_progress
  ADD COLUMN IF NOT EXISTS current_page INTEGER NOT NULL DEFAULT 1;

-- Backfill: set current_page to max_page_reached for existing rows
UPDATE reading_progress
  SET current_page = max_page_reached
  WHERE current_page = 1 AND max_page_reached > 1;
