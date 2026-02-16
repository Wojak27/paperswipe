-- Add most_read/least_read to sort_preference options and make least_read the default
ALTER TABLE projects DROP CONSTRAINT IF EXISTS projects_sort_preference_check;
ALTER TABLE projects ADD CONSTRAINT projects_sort_preference_check
  CHECK (sort_preference IN ('newest', 'oldest', 'most_cited', 'least_cited', 'most_read', 'least_read'));

ALTER TABLE projects ALTER COLUMN sort_preference SET DEFAULT 'least_read';
