-- Migration: Add pdf_path to papers and setup storage

-- 1. Add pdf_path column
ALTER TABLE papers ADD COLUMN IF NOT EXISTS pdf_path TEXT;

COMMENT ON COLUMN papers.pdf_path IS 'Path to the PDF file in Supabase Storage (papers bucket)';

-- 2. Create storage bucket if it doesn't exist
-- Note: managing storage buckets via SQL is specific to Supabase extensions, 
-- but usually done via dashboard or client. We'll try to insert into storage.buckets if accessible,
-- otherwise user might need to do this in dashboard.
INSERT INTO storage.buckets (id, name, public)
VALUES ('papers', 'papers', true)
ON CONFLICT (id) DO NOTHING;

-- 3. Policy to allow public read of PDFs
CREATE POLICY "Public Access"
ON storage.objects FOR SELECT
USING ( bucket_id = 'papers' );

-- 4. Policy to allow authenticated uploads (processing role)
CREATE POLICY "System Uploads"
ON storage.objects FOR INSERT
WITH CHECK ( bucket_id = 'papers' );

-- 5. Policy to allow authenticated updates
CREATE POLICY "System Updates"
ON storage.objects FOR UPDATE
USING ( bucket_id = 'papers' );
