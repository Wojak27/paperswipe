-- Migration: User PDF Uploads with Deduplication
-- Allows users to upload PDFs for papers that can't load (blocked or not OA)
-- Features: hash-based deduplication, shared access across users, upload quotas

-- Table for PDF file storage (deduplicated by hash)
CREATE TABLE pdf_files (
  sha256_hash TEXT PRIMARY KEY,
  storage_path TEXT NOT NULL,           -- Path in Supabase Storage
  file_size INTEGER NOT NULL,           -- Compressed size in bytes
  original_size INTEGER NOT NULL,       -- Original size before compression
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Table linking works to uploaded PDFs (shared across all users)
-- When a PDF is uploaded for a work, ALL users can access it
CREATE TABLE work_pdfs (
  work_id TEXT NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  pdf_hash TEXT NOT NULL REFERENCES pdf_files(sha256_hash) ON DELETE CASCADE,
  uploaded_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  is_primary BOOLEAN DEFAULT TRUE,      -- If multiple PDFs, which is default
  created_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (work_id, pdf_hash)
);

-- Track which users have upload quota used (for free tier limit)
CREATE TABLE user_upload_credits (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  uploads_used INTEGER DEFAULT 0,
  last_upload_at TIMESTAMPTZ
);

-- Indexes for performance
CREATE INDEX idx_work_pdfs_hash ON work_pdfs(pdf_hash);
CREATE INDEX idx_work_pdfs_uploader ON work_pdfs(uploaded_by);
CREATE INDEX idx_work_pdfs_work ON work_pdfs(work_id);
CREATE INDEX idx_pdf_files_size ON pdf_files(file_size);

-- RLS Policies

-- pdf_files: anyone can read (needed to serve PDFs), authenticated can insert
ALTER TABLE pdf_files ENABLE ROW LEVEL SECURITY;

CREATE POLICY "pdf_files_public_read" ON pdf_files
  FOR SELECT USING (true);

CREATE POLICY "pdf_files_auth_insert" ON pdf_files
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');

-- work_pdfs: anyone can read (shared access), authenticated can insert
ALTER TABLE work_pdfs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "work_pdfs_public_read" ON work_pdfs
  FOR SELECT USING (true);

CREATE POLICY "work_pdfs_auth_insert" ON work_pdfs
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');

-- user_upload_credits: users own their record, service role can manage
ALTER TABLE user_upload_credits ENABLE ROW LEVEL SECURITY;

CREATE POLICY "upload_credits_select_own" ON user_upload_credits
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "upload_credits_insert_own" ON user_upload_credits
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "upload_credits_update_own" ON user_upload_credits
  FOR UPDATE USING (auth.uid() = user_id);

-- Storage bucket for user-uploaded PDFs (50MB limit per file)
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('user-pdfs', 'user-pdfs', true, 52428800)
ON CONFLICT (id) DO NOTHING;

-- Storage policies
-- Drop existing policies if they exist (for idempotency)
DROP POLICY IF EXISTS "user_pdfs_auth_upload" ON storage.objects;
DROP POLICY IF EXISTS "user_pdfs_public_read" ON storage.objects;

-- Authenticated users can upload to user-pdfs bucket
CREATE POLICY "user_pdfs_auth_upload" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'user-pdfs'
    AND auth.role() = 'authenticated'
  );

-- Public read access for user-pdfs bucket
CREATE POLICY "user_pdfs_public_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'user-pdfs');
