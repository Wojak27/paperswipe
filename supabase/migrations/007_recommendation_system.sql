-- Migration 007: Recommendation System with Vector Search
-- Adds: paper_stats, user_slates, category_exploration, paper_cooccurrence,
--       paper_embeddings, user_impressions, project_storage_usage
-- Enhances: papers (tsv, pdf_size), profiles (storage), interactions (indices)

-- Enable pgvector extension for vector similarity search
CREATE EXTENSION IF NOT EXISTS vector;

-- ============================================================================
-- PART 1: NEW TABLES
-- ============================================================================

-- Table: paper_stats
-- Stores aggregated popularity metrics for each paper
CREATE TABLE IF NOT EXISTS paper_stats (
  paper_id TEXT PRIMARY KEY REFERENCES papers(id) ON DELETE CASCADE,
  hot_count INTEGER DEFAULT 0,
  bookmark_count INTEGER DEFAULT 0,
  skip_count INTEGER DEFAULT 0,
  last_hot_at TIMESTAMPTZ,
  popularity_score FLOAT DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_paper_stats_popularity ON paper_stats(popularity_score DESC);
CREATE INDEX IF NOT EXISTS idx_paper_stats_last_hot ON paper_stats(last_hot_at DESC NULLS LAST);

COMMENT ON TABLE paper_stats IS 'Aggregated interaction statistics for papers';
COMMENT ON COLUMN paper_stats.popularity_score IS 'Time-decayed popularity score for ranking';

-- Table: user_slates
-- Stores daily pre-computed feed IDs per user and mode
CREATE TABLE IF NOT EXISTS user_slates (
  user_id UUID REFERENCES profiles(user_id) ON DELETE CASCADE,
  date DATE DEFAULT CURRENT_DATE,
  mode TEXT NOT NULL CHECK (mode IN ('new', 'relevant', 'smart')),
  paper_ids TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (user_id, date, mode)
);

CREATE INDEX IF NOT EXISTS idx_user_slates_date ON user_slates(date);
CREATE INDEX IF NOT EXISTS idx_user_slates_user_mode ON user_slates(user_id, mode);

COMMENT ON TABLE user_slates IS 'Daily pre-generated paper recommendation slates per user';

-- Table: category_exploration
-- Tracks per-user category trial/success stats for exploration algorithm
CREATE TABLE IF NOT EXISTS category_exploration (
  user_id UUID REFERENCES profiles(user_id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  trials INTEGER DEFAULT 0,
  successes INTEGER DEFAULT 0,
  last_shown_at TIMESTAMPTZ,
  exploration_weight FLOAT DEFAULT 0.15 CHECK (exploration_weight >= 0 AND exploration_weight <= 1),
  PRIMARY KEY (user_id, category)
);

CREATE INDEX IF NOT EXISTS idx_category_exploration_user ON category_exploration(user_id);

COMMENT ON TABLE category_exploration IS 'Thompson sampling stats for category exploration';

-- Table: paper_cooccurrence
-- Simple collaborative filtering: papers that users hot/bookmarked together
CREATE TABLE IF NOT EXISTS paper_cooccurrence (
  paper_a TEXT NOT NULL,
  paper_b TEXT NOT NULL,
  co_hot_count INTEGER DEFAULT 0,
  co_bookmark_count INTEGER DEFAULT 0,
  score FLOAT DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (paper_a, paper_b),
  CHECK (paper_a < paper_b) -- Ensure consistent ordering
);

CREATE INDEX IF NOT EXISTS idx_cooccurrence_a_score ON paper_cooccurrence(paper_a, score DESC);
CREATE INDEX IF NOT EXISTS idx_cooccurrence_b_score ON paper_cooccurrence(paper_b, score DESC);

COMMENT ON TABLE paper_cooccurrence IS 'Co-occurrence matrix for collaborative filtering';

-- Table: paper_embeddings
-- Vector embeddings for semantic search (LangChain + OpenAI)
CREATE TABLE IF NOT EXISTS paper_embeddings (
  paper_id TEXT PRIMARY KEY REFERENCES papers(id) ON DELETE CASCADE,
  embedding vector(1536), -- OpenAI text-embedding-3-small dimensions
  model_version TEXT DEFAULT 'text-embedding-3-small',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- IVFFlat index for fast approximate nearest neighbor search
CREATE INDEX IF NOT EXISTS idx_paper_embeddings_vector
  ON paper_embeddings USING ivfflat (embedding vector_cosine_ops)
  WITH (lists = 100);

COMMENT ON TABLE paper_embeddings IS 'Semantic vector embeddings for AI-powered search (Pro feature)';

-- Table: user_impressions
-- Tracks which papers were shown to users (for no-repeat-today rule)
CREATE TABLE IF NOT EXISTS user_impressions (
  user_id UUID REFERENCES profiles(user_id) ON DELETE CASCADE,
  paper_id TEXT NOT NULL,
  shown_at TIMESTAMPTZ DEFAULT NOW(),
  shown_date DATE NOT NULL,
  PRIMARY KEY (user_id, paper_id, shown_date)
);

CREATE INDEX IF NOT EXISTS idx_impressions_user_date ON user_impressions(user_id, shown_date);

COMMENT ON TABLE user_impressions IS 'Tracks papers shown to users for daily exclusion';

-- Trigger function to automatically set shown_date from shown_at
CREATE OR REPLACE FUNCTION set_impression_date()
RETURNS TRIGGER AS $$
BEGIN
  NEW.shown_date := DATE(NEW.shown_at);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_impression_date_trigger ON user_impressions;
CREATE TRIGGER set_impression_date_trigger
  BEFORE INSERT OR UPDATE ON user_impressions
  FOR EACH ROW
  EXECUTE FUNCTION set_impression_date();

-- Table: project_storage_usage
-- Tracks storage usage per project for quota enforcement
CREATE TABLE IF NOT EXISTS project_storage_usage (
  project_id UUID PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
  paper_count INTEGER DEFAULT 0,
  total_bytes BIGINT DEFAULT 0,
  last_updated TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_storage_project ON project_storage_usage(project_id);

COMMENT ON TABLE project_storage_usage IS 'Per-project storage tracking for quota limits';

-- ============================================================================
-- PART 2: ENHANCE EXISTING TABLES
-- ============================================================================

-- Add tsvector column for full-text search
ALTER TABLE papers ADD COLUMN IF NOT EXISTS tsv tsvector;
ALTER TABLE papers ADD COLUMN IF NOT EXISTS pdf_size_bytes BIGINT;

-- Create GIN index for fast text search
CREATE INDEX IF NOT EXISTS papers_tsv_idx ON papers USING GIN(tsv);

-- Trigger function to maintain tsvector automatically
CREATE OR REPLACE FUNCTION papers_tsv_trigger() RETURNS trigger AS $$
BEGIN
  NEW.tsv := to_tsvector('english', COALESCE(NEW.title,'') || ' ' || COALESCE(NEW.abstract,''));
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger to update tsvector on insert/update
DROP TRIGGER IF EXISTS papers_tsv_update ON papers;
CREATE TRIGGER papers_tsv_update
  BEFORE INSERT OR UPDATE ON papers
  FOR EACH ROW
  EXECUTE FUNCTION papers_tsv_trigger();

-- Add storage columns to profiles
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS storage_used_bytes BIGINT DEFAULT 0;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS max_storage_bytes BIGINT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS feed_mode TEXT DEFAULT 'new' CHECK (feed_mode IN ('new', 'relevant', 'smart'));

COMMENT ON COLUMN profiles.storage_used_bytes IS 'Total storage used across all projects (in bytes)';
COMMENT ON COLUMN profiles.max_storage_bytes IS 'Storage limit: NULL = unlimited (pro), 20*1024*1024 = 20MB limit for free tier (20 papers × ~1MB each)';
COMMENT ON COLUMN profiles.feed_mode IS 'User feed preference: new (trending), relevant (personalized), smart (AI-powered, Pro only)';

-- Add indices to interactions for time-based queries
CREATE INDEX IF NOT EXISTS idx_interactions_created_at ON interactions(created_at);
-- Composite index for user-based time queries (avoids function in index)
CREATE INDEX IF NOT EXISTS idx_interactions_user_created ON interactions(user_id, created_at);

-- ============================================================================
-- PART 3: FUNCTIONS
-- ============================================================================

-- Function: match_papers
-- Vector similarity search using cosine distance
CREATE OR REPLACE FUNCTION match_papers(
  query_embedding vector(1536),
  match_threshold float DEFAULT 0.7,
  match_count int DEFAULT 20
)
RETURNS TABLE (
  paper_id TEXT,
  similarity float
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    pe.paper_id,
    1 - (pe.embedding <=> query_embedding) AS similarity
  FROM paper_embeddings pe
  WHERE 1 - (pe.embedding <=> query_embedding) > match_threshold
  ORDER BY pe.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;

COMMENT ON FUNCTION match_papers IS 'Find semantically similar papers using vector embeddings';

-- Function: check_project_storage_limit
-- Enforces storage limits when adding papers to projects
CREATE OR REPLACE FUNCTION check_project_storage_limit()
RETURNS TRIGGER AS $$
DECLARE
  user_tier TEXT;
  user_id_var UUID;
  project_paper_count INTEGER;
  user_storage_bytes BIGINT;
  max_storage BIGINT;
BEGIN
  -- Get project owner and their tier
  SELECT p.user_id, pr.subscription_tier, pr.storage_used_bytes, pr.max_storage_bytes
  INTO user_id_var, user_tier, user_storage_bytes, max_storage
  FROM projects p
  JOIN profiles pr ON p.user_id = pr.user_id
  WHERE p.id = NEW.project_id;

  -- Get current paper count in project
  SELECT COALESCE(paper_count, 0)
  INTO project_paper_count
  FROM project_storage_usage
  WHERE project_id = NEW.project_id;

  -- Free tier: 20 papers max per project
  IF user_tier = 'free' THEN
    IF project_paper_count >= 20 THEN
      RAISE EXCEPTION 'Free tier limited to 20 papers per project. Upgrade to Pro for unlimited papers and 10GB storage.'
        USING HINT = 'Visit /pro to upgrade';
    END IF;
  -- Pro tier: 10GB total storage limit
  ELSIF user_tier = 'pro' THEN
    IF max_storage IS NOT NULL AND user_storage_bytes >= max_storage THEN
      RAISE EXCEPTION 'Storage limit reached. Contact support to increase limit.'
        USING HINT = 'Current limit: ' || pg_size_pretty(max_storage);
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger to check storage limits
DROP TRIGGER IF EXISTS check_project_storage ON project_papers;
CREATE TRIGGER check_project_storage
  BEFORE INSERT ON project_papers
  FOR EACH ROW
  EXECUTE FUNCTION check_project_storage_limit();

-- Function: update_project_storage
-- Maintains storage usage counts when papers are added/removed
CREATE OR REPLACE FUNCTION update_project_storage()
RETURNS TRIGGER AS $$
DECLARE
  paper_size BIGINT;
  user_id_var UUID;
BEGIN
  -- Get paper size
  SELECT COALESCE(pdf_size_bytes, 1048576) -- Default 1MB if unknown
  INTO paper_size
  FROM papers
  WHERE id = COALESCE(NEW.paper_id, OLD.paper_id);

  -- Get project owner
  SELECT user_id INTO user_id_var
  FROM projects
  WHERE id = COALESCE(NEW.project_id, OLD.project_id);

  IF TG_OP = 'INSERT' THEN
    -- Increment project storage
    INSERT INTO project_storage_usage (project_id, paper_count, total_bytes)
    VALUES (NEW.project_id, 1, paper_size)
    ON CONFLICT (project_id) DO UPDATE
    SET paper_count = project_storage_usage.paper_count + 1,
        total_bytes = project_storage_usage.total_bytes + paper_size,
        last_updated = NOW();

    -- Increment user total storage
    UPDATE profiles
    SET storage_used_bytes = COALESCE(storage_used_bytes, 0) + paper_size
    WHERE user_id = user_id_var;

  ELSIF TG_OP = 'DELETE' THEN
    -- Decrement project storage
    UPDATE project_storage_usage
    SET paper_count = GREATEST(paper_count - 1, 0),
        total_bytes = GREATEST(total_bytes - paper_size, 0),
        last_updated = NOW()
    WHERE project_id = OLD.project_id;

    -- Decrement user total storage
    UPDATE profiles
    SET storage_used_bytes = GREATEST(COALESCE(storage_used_bytes, 0) - paper_size, 0)
    WHERE user_id = user_id_var;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

-- Create trigger to maintain storage counts
DROP TRIGGER IF EXISTS update_project_storage_trigger ON project_papers;
CREATE TRIGGER update_project_storage_trigger
  AFTER INSERT OR DELETE ON project_papers
  FOR EACH ROW
  EXECUTE FUNCTION update_project_storage();

-- ============================================================================
-- PART 4: BACKFILL DATA
-- ============================================================================

-- Backfill paper_stats from existing interactions
INSERT INTO paper_stats (paper_id, hot_count, bookmark_count, skip_count, last_hot_at, popularity_score, updated_at)
SELECT
  paper_id,
  COUNT(*) FILTER (WHERE action = 'hot') as hot_count,
  COUNT(*) FILTER (WHERE action = 'bookmark') as bookmark_count,
  COUNT(*) FILTER (WHERE action = 'skip') as skip_count,
  MAX(created_at) FILTER (WHERE action = 'hot') as last_hot_at,
  COUNT(*) FILTER (WHERE action = 'hot') *
    CASE
      WHEN MAX(created_at) FILTER (WHERE action = 'hot') IS NULL THEN 0
      ELSE exp(-EXTRACT(epoch FROM NOW() - MAX(created_at) FILTER (WHERE action = 'hot')) / 86400 / 2)
    END as popularity_score,
  NOW() as updated_at
FROM interactions
GROUP BY paper_id
ON CONFLICT (paper_id) DO UPDATE SET
  hot_count = EXCLUDED.hot_count,
  bookmark_count = EXCLUDED.bookmark_count,
  skip_count = EXCLUDED.skip_count,
  last_hot_at = EXCLUDED.last_hot_at,
  popularity_score = EXCLUDED.popularity_score,
  updated_at = EXCLUDED.updated_at;

-- Backfill tsvectors for existing papers
UPDATE papers
SET tsv = to_tsvector('english', COALESCE(title,'') || ' ' || COALESCE(abstract,''))
WHERE tsv IS NULL;

-- Backfill project_storage_usage for existing projects
INSERT INTO project_storage_usage (project_id, paper_count, total_bytes, last_updated)
SELECT
  pp.project_id,
  COUNT(*) as paper_count,
  SUM(COALESCE(p.pdf_size_bytes, 1048576)) as total_bytes,
  NOW()
FROM project_papers pp
LEFT JOIN papers p ON pp.paper_id = p.id
GROUP BY pp.project_id
ON CONFLICT (project_id) DO UPDATE SET
  paper_count = EXCLUDED.paper_count,
  total_bytes = EXCLUDED.total_bytes,
  last_updated = EXCLUDED.last_updated;

-- Set max_storage_bytes for free tier users (NULL = unlimited for pro)
UPDATE profiles
SET max_storage_bytes = NULL
WHERE subscription_tier = 'pro' AND max_storage_bytes IS NULL;

-- Don't set limit for free tier to allow existing users to keep their data
-- New limit will only apply to new papers added after this migration

-- ============================================================================
-- PART 5: RLS POLICIES
-- ============================================================================

-- Enable RLS on new tables
ALTER TABLE user_slates ENABLE ROW LEVEL SECURITY;
ALTER TABLE category_exploration ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_impressions ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_storage_usage ENABLE ROW LEVEL SECURITY;

-- Policies for user_slates
CREATE POLICY "Users can view their own slates"
  ON user_slates FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can manage all slates"
  ON user_slates FOR ALL
  USING (auth.uid() IS NOT NULL);

-- Policies for category_exploration
CREATE POLICY "Users can view their own exploration stats"
  ON category_exploration FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can manage exploration stats"
  ON category_exploration FOR ALL
  USING (auth.uid() IS NOT NULL);

-- Policies for user_impressions
CREATE POLICY "Users can view their own impressions"
  ON user_impressions FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can manage impressions"
  ON user_impressions FOR ALL
  USING (auth.uid() IS NOT NULL);

-- Policies for project_storage_usage
CREATE POLICY "Users can view storage for their projects"
  ON project_storage_usage FOR SELECT
  USING (
    project_id IN (
      SELECT id FROM projects WHERE user_id = auth.uid()
    )
  );

-- Public read access to paper_stats, paper_embeddings, paper_cooccurrence
-- (no sensitive user data, useful for ranking)
ALTER TABLE paper_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE paper_embeddings ENABLE ROW LEVEL SECURITY;
ALTER TABLE paper_cooccurrence ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view paper stats"
  ON paper_stats FOR SELECT
  USING (true);

CREATE POLICY "Anyone can view paper embeddings"
  ON paper_embeddings FOR SELECT
  USING (true);

CREATE POLICY "Anyone can view paper cooccurrence"
  ON paper_cooccurrence FOR SELECT
  USING (true);

-- ============================================================================
-- MIGRATION COMPLETE
-- ============================================================================

-- Add migration completion marker
COMMENT ON EXTENSION vector IS 'Migration 007 completed: Recommendation system with vector search enabled';
