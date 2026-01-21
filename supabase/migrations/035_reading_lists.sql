-- Migration: Reading Lists (Public Projects)
-- Adds ability to publish projects as public reading lists

-- Add username column to profiles (required for URL structure)
ALTER TABLE profiles
ADD COLUMN IF NOT EXISTS username TEXT UNIQUE;

-- Create index for fast username lookups
CREATE INDEX IF NOT EXISTS idx_profiles_username ON profiles(username);

-- Add is_public and slug columns to projects
ALTER TABLE projects
ADD COLUMN IF NOT EXISTS is_public BOOLEAN DEFAULT FALSE;

ALTER TABLE projects
ADD COLUMN IF NOT EXISTS slug TEXT;

-- Create unique constraint: slug must be unique per user
CREATE UNIQUE INDEX IF NOT EXISTS idx_projects_user_slug
ON projects(user_id, slug)
WHERE slug IS NOT NULL;

-- Create index for efficient public project lookups
CREATE INDEX IF NOT EXISTS idx_projects_public ON projects(is_public) WHERE is_public = TRUE;

-- Drop existing RLS policies for projects that need modification
DROP POLICY IF EXISTS "Users can view own projects" ON projects;

-- New RLS Policy: Users can view own projects OR public projects
CREATE POLICY "Users can view own or public projects"
  ON projects FOR SELECT
  USING (
    auth.uid() = user_id
    OR is_public = TRUE
  );

-- Drop existing RLS policies for project_papers that need modification
DROP POLICY IF EXISTS "Users can view papers in own projects" ON project_papers;

-- New RLS Policy: View papers in own projects OR in public projects
CREATE POLICY "Users can view papers in own or public projects"
  ON project_papers FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = project_papers.project_id
        AND (projects.user_id = auth.uid() OR projects.is_public = TRUE)
    )
  );

-- Function to generate a unique slug from project name
CREATE OR REPLACE FUNCTION generate_project_slug(project_name TEXT, project_user_id UUID)
RETURNS TEXT AS $$
DECLARE
  base_slug TEXT;
  final_slug TEXT;
  counter INTEGER := 0;
BEGIN
  -- Convert name to lowercase, replace spaces with hyphens, remove special chars
  base_slug := lower(regexp_replace(project_name, '[^a-zA-Z0-9\s-]', '', 'g'));
  base_slug := regexp_replace(base_slug, '\s+', '-', 'g');
  base_slug := regexp_replace(base_slug, '-+', '-', 'g');
  base_slug := trim(both '-' from base_slug);

  -- If empty after processing, use 'reading-list'
  IF base_slug = '' OR base_slug IS NULL THEN
    base_slug := 'reading-list';
  END IF;

  final_slug := base_slug;

  -- Check for uniqueness and append counter if needed
  WHILE EXISTS (
    SELECT 1 FROM projects
    WHERE user_id = project_user_id
    AND slug = final_slug
  ) LOOP
    counter := counter + 1;
    final_slug := base_slug || '-' || counter;
  END LOOP;

  RETURN final_slug;
END;
$$ LANGUAGE plpgsql;

-- Success message
DO $$
BEGIN
  RAISE NOTICE 'Reading lists migration complete!';
  RAISE NOTICE 'Added: profiles.username, projects.is_public, projects.slug';
  RAISE NOTICE 'Updated RLS policies to allow public project viewing';
END $$;
