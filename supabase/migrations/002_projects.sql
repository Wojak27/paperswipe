-- Migration: Projects and Promo Codes
-- Adds project management and promotional codes functionality

-- Add subscription_tier to profiles
ALTER TABLE profiles
ADD COLUMN IF NOT EXISTS subscription_tier TEXT DEFAULT 'free' CHECK (subscription_tier IN ('free', 'pro'));

-- Create projects table
CREATE TABLE IF NOT EXISTS projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  is_default BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  UNIQUE(user_id, name)
);

-- Create project_papers junction table
CREATE TABLE IF NOT EXISTS project_papers (
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  paper_id TEXT NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
  added_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  PRIMARY KEY (project_id, paper_id)
);

-- Create promo_codes table
CREATE TABLE IF NOT EXISTS promo_codes (
  code TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('discount', 'free_forever')),
  discount_percent INTEGER, -- NULL for free_forever
  max_uses INTEGER,
  current_uses INTEGER DEFAULT 0,
  expires_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Create user_promo_codes table (tracks redemptions)
CREATE TABLE IF NOT EXISTS user_promo_codes (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  code TEXT NOT NULL REFERENCES promo_codes(code) ON DELETE CASCADE,
  redeemed_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  PRIMARY KEY (user_id, code)
);

-- RLS Policies for projects
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own projects"
  ON projects FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create own projects"
  ON projects FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own projects"
  ON projects FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own projects"
  ON projects FOR DELETE
  USING (auth.uid() = user_id);

-- RLS Policies for project_papers
ALTER TABLE project_papers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view papers in own projects"
  ON project_papers FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = project_papers.project_id
        AND projects.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can add papers to own projects"
  ON project_papers FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = project_papers.project_id
        AND projects.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can remove papers from own projects"
  ON project_papers FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = project_papers.project_id
        AND projects.user_id = auth.uid()
    )
  );

-- RLS Policies for promo_codes (public read, admin only write)
ALTER TABLE promo_codes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view active promo codes"
  ON promo_codes FOR SELECT
  USING (
    (expires_at IS NULL OR expires_at > now())
    AND (max_uses IS NULL OR current_uses < max_uses)
  );

-- RLS Policies for user_promo_codes
ALTER TABLE user_promo_codes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own promo redemptions"
  ON user_promo_codes FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can redeem promo codes"
  ON user_promo_codes FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_projects_user_id ON projects(user_id);
CREATE INDEX IF NOT EXISTS idx_project_papers_project_id ON project_papers(project_id);
CREATE INDEX IF NOT EXISTS idx_project_papers_paper_id ON project_papers(paper_id);
CREATE INDEX IF NOT EXISTS idx_promo_codes_expires_at ON promo_codes(expires_at);
CREATE INDEX IF NOT EXISTS idx_user_promo_codes_user_id ON user_promo_codes(user_id);

-- Function to create default project for new users
CREATE OR REPLACE FUNCTION create_default_project()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO projects (user_id, name, is_default)
  VALUES (NEW.id, 'Bookmarks', TRUE);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to create default project on user creation
CREATE TRIGGER on_auth_user_created_project
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION create_default_project();

-- Function to enforce project limits
CREATE OR REPLACE FUNCTION check_project_limit()
RETURNS TRIGGER AS $$
DECLARE
  user_tier TEXT;
  project_count INTEGER;
BEGIN
  -- Get user's subscription tier
  SELECT subscription_tier INTO user_tier
  FROM profiles
  WHERE user_id = NEW.user_id;

  -- Count non-default projects
  SELECT COUNT(*) INTO project_count
  FROM projects
  WHERE user_id = NEW.user_id
    AND is_default = FALSE;

  -- Free tier: max 2 custom projects (+ 1 default = 3 total)
  IF user_tier = 'free' AND project_count >= 2 AND NEW.is_default = FALSE THEN
    RAISE EXCEPTION 'Free tier allows maximum 2 custom projects. Upgrade to Pro for unlimited projects.';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER enforce_project_limit
  BEFORE INSERT ON projects
  FOR EACH ROW
  EXECUTE FUNCTION check_project_limit();

-- Insert some example promo codes (for testing/your use)
INSERT INTO promo_codes (code, type, discount_percent, max_uses, expires_at)
VALUES
  ('FOUNDER2025', 'free_forever', NULL, 100, NULL),
  ('EARLY50', 'discount', 50, 500, now() + interval '90 days')
ON CONFLICT (code) DO NOTHING;
