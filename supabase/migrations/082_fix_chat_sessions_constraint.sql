-- Add a proper unique constraint that Supabase upsert can reference.
-- The existing functional index with COALESCE can't be used by ON CONFLICT.
-- Use a generated column to handle NULL project_id.
ALTER TABLE chat_sessions
  ADD COLUMN IF NOT EXISTS project_id_key UUID GENERATED ALWAYS AS (COALESCE(project_id, '00000000-0000-0000-0000-000000000000')) STORED;

ALTER TABLE chat_sessions
  ADD CONSTRAINT chat_sessions_user_work_project_unique
  UNIQUE (user_id, work_id, project_id_key);
