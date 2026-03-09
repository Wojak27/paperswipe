-- Add model column to blog_generation_jobs so each job can use a different LLM model.
ALTER TABLE blog_generation_jobs ADD COLUMN IF NOT EXISTS model TEXT;
