-- Add sort preference column to projects
ALTER TABLE projects
ADD COLUMN IF NOT EXISTS sort_preference TEXT DEFAULT 'newest' CHECK (sort_preference IN ('newest', 'oldest', 'most_cited', 'least_cited'));
