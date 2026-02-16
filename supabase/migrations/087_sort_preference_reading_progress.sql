-- Add reading_progress to sort_preference options and make it the default
ALTER TABLE projects DROP CONSTRAINT IF EXISTS projects_sort_preference_check;
ALTER TABLE projects ADD CONSTRAINT projects_sort_preference_check
  CHECK (sort_preference IN ('newest', 'oldest', 'most_cited', 'least_cited', 'reading_progress'));

ALTER TABLE projects ALTER COLUMN sort_preference SET DEFAULT 'reading_progress';
