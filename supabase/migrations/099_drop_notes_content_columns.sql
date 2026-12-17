-- Migration 099: Drop content columns after verifying all notes migrated to storage.
-- Only apply AFTER running scripts/migrate-notes-to-storage.ts successfully.

DO $$
DECLARE
  unmigrated_project INTEGER;
  unmigrated_paper INTEGER;
BEGIN
  SELECT COUNT(*) INTO unmigrated_project
  FROM project_notes
  WHERE storage_path IS NULL AND content IS NOT NULL AND content != '';

  SELECT COUNT(*) INTO unmigrated_paper
  FROM paper_notes
  WHERE storage_path IS NULL AND content IS NOT NULL AND content != '';

  IF unmigrated_project > 0 OR unmigrated_paper > 0 THEN
    RAISE EXCEPTION 'Unmigrated notes remain: % project, % paper', unmigrated_project, unmigrated_paper;
  END IF;
END $$;

ALTER TABLE project_notes DROP COLUMN IF EXISTS content;
ALTER TABLE paper_notes DROP COLUMN IF EXISTS content;
