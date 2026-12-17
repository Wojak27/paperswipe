-- Migration 098: Move note content from DB to Supabase Storage
-- Adds storage_path column to project_notes and paper_notes.
-- Content column is kept temporarily for backward compatibility during data migration.

-- Create private storage bucket for user notes (5MB limit)
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('user-notes', 'user-notes', false, 5242880)
ON CONFLICT (id) DO NOTHING;

-- Add storage_path column to project_notes
ALTER TABLE project_notes ADD COLUMN IF NOT EXISTS storage_path TEXT;

-- Add storage_path column to paper_notes
ALTER TABLE paper_notes ADD COLUMN IF NOT EXISTS storage_path TEXT;
