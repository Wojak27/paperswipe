-- Migration: PDF Reference Counting and Re-upload Support
-- Adds reference counting for PDF files to enable cleanup when no longer needed
-- Also allows users to delete/replace their own uploads

-- Add reference count to pdf_files
ALTER TABLE pdf_files ADD COLUMN IF NOT EXISTS reference_count INTEGER DEFAULT 0;

-- Update existing reference counts based on current work_pdfs
UPDATE pdf_files pf
SET reference_count = (
  SELECT COUNT(*) FROM work_pdfs wp WHERE wp.pdf_hash = pf.sha256_hash
);

-- Function to increment reference count
CREATE OR REPLACE FUNCTION increment_pdf_reference()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE pdf_files
  SET reference_count = reference_count + 1
  WHERE sha256_hash = NEW.pdf_hash;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Function to decrement reference count and cleanup if zero
CREATE OR REPLACE FUNCTION decrement_pdf_reference()
RETURNS TRIGGER AS $$
DECLARE
  current_count INTEGER;
  file_path TEXT;
BEGIN
  -- Decrement the count
  UPDATE pdf_files
  SET reference_count = reference_count - 1
  WHERE sha256_hash = OLD.pdf_hash
  RETURNING reference_count, storage_path INTO current_count, file_path;

  -- If count reaches 0, delete the file record (storage cleanup handled separately)
  IF current_count <= 0 THEN
    DELETE FROM pdf_files WHERE sha256_hash = OLD.pdf_hash;
    -- Note: Actual storage file deletion should be handled by an edge function
    -- or scheduled job that checks for orphaned files
  END IF;

  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

-- Create triggers for reference counting
DROP TRIGGER IF EXISTS trigger_increment_pdf_ref ON work_pdfs;
CREATE TRIGGER trigger_increment_pdf_ref
  AFTER INSERT ON work_pdfs
  FOR EACH ROW
  EXECUTE FUNCTION increment_pdf_reference();

DROP TRIGGER IF EXISTS trigger_decrement_pdf_ref ON work_pdfs;
CREATE TRIGGER trigger_decrement_pdf_ref
  AFTER DELETE ON work_pdfs
  FOR EACH ROW
  EXECUTE FUNCTION decrement_pdf_reference();

-- Allow users to delete their own work_pdfs entries (for re-upload)
DROP POLICY IF EXISTS "work_pdfs_delete_own" ON work_pdfs;
CREATE POLICY "work_pdfs_delete_own" ON work_pdfs
  FOR DELETE USING (auth.uid() = uploaded_by);

-- Allow users to update their own work_pdfs entries
DROP POLICY IF EXISTS "work_pdfs_update_own" ON work_pdfs;
CREATE POLICY "work_pdfs_update_own" ON work_pdfs
  FOR UPDATE USING (auth.uid() = uploaded_by);

-- Storage policy for deleting files (only service role should do this)
DROP POLICY IF EXISTS "user_pdfs_service_delete" ON storage.objects;
CREATE POLICY "user_pdfs_service_delete" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'user-pdfs'
    AND auth.role() = 'service_role'
  );

-- Function to cleanup orphaned storage files (called by scheduled job)
CREATE OR REPLACE FUNCTION cleanup_orphaned_pdfs()
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER := 0;
BEGIN
  -- Delete pdf_files records where reference_count is 0 or less
  -- This will be orphaned files that need storage cleanup
  DELETE FROM pdf_files WHERE reference_count <= 0;
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;
