-- Migration 094: Rename job step statuses and add research phases
--
-- Old statuses: pending, outline, writing, citations, images, review, completed, failed
-- New statuses: pending, planning, researching, researched, writing, citing, illustrating, completed, failed

-- Map old status names to new ones
UPDATE blog_generation_jobs SET status = 'planning' WHERE status = 'outline';
UPDATE blog_generation_jobs SET status = 'citing' WHERE status = 'citations';
UPDATE blog_generation_jobs SET status = 'illustrating' WHERE status = 'images';
UPDATE blog_generation_jobs SET status = 'completed' WHERE status = 'review';

-- Drop old constraint and add new one with updated statuses
ALTER TABLE blog_generation_jobs
  DROP CONSTRAINT IF EXISTS blog_generation_jobs_status_check;

ALTER TABLE blog_generation_jobs
  ADD CONSTRAINT blog_generation_jobs_status_check
  CHECK (status IN ('pending', 'planning', 'researching', 'researched', 'writing', 'finding_images', 'citing', 'illustrating', 'completed', 'failed'));
