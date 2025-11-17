-- Alert system: Replace Google Scholar email alerts with swiping interface
-- Supports: keyword/author/category searches (arXiv) + related papers alerts

-- ============================================================================
-- Table: scholar_alerts
-- Stores user alert configurations
-- ============================================================================
CREATE TABLE scholar_alerts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Alert type
  alert_type TEXT NOT NULL CHECK (alert_type IN ('keyword', 'author', 'category', 'related_papers')),

  -- Alert configuration (flexible JSONB based on type)
  -- Examples:
  --   keyword: {"query": "machine learning transformers", "categories": ["cs.AI", "cs.LG"]}
  --   author: {"author_name": "Geoffrey Hinton", "author_id": "..."}
  --   category: {"categories": ["cs.CV", "cs.RO"]}
  --   related_papers: {"seed_paper_id": "2103.00020", "seed_paper_title": "..."}
  config JSONB NOT NULL,

  -- User-friendly metadata
  name TEXT NOT NULL, -- e.g., "Transformer Papers", "Geoffrey Hinton's Work"
  is_active BOOLEAN DEFAULT TRUE,

  -- Processing metadata
  last_checked_at TIMESTAMPTZ,
  last_triggered_at TIMESTAMPTZ, -- When new papers were last found
  papers_found_count INTEGER DEFAULT 0, -- Total papers discovered

  -- Timestamps
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Indexes for common queries
  CONSTRAINT alert_name_not_empty CHECK (LENGTH(TRIM(name)) > 0)
);

-- Index for fetching user's alerts
CREATE INDEX idx_scholar_alerts_user_active ON scholar_alerts(user_id, is_active);
CREATE INDEX idx_scholar_alerts_type ON scholar_alerts(alert_type);
CREATE INDEX idx_scholar_alerts_last_checked ON scholar_alerts(last_checked_at) WHERE is_active = TRUE;

-- ============================================================================
-- Table: alert_papers
-- Tracks which papers were discovered by which alerts
-- ============================================================================
CREATE TABLE alert_papers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  alert_id UUID NOT NULL REFERENCES scholar_alerts(id) ON DELETE CASCADE,
  paper_id TEXT NOT NULL REFERENCES papers(id) ON DELETE CASCADE,

  -- Discovery metadata
  discovered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  relevance_score FLOAT, -- Algorithm-specific relevance (0-1)

  -- User interaction tracking
  presented_to_user BOOLEAN DEFAULT FALSE,
  presented_at TIMESTAMPTZ,

  -- Prevent duplicate discoveries
  UNIQUE(alert_id, paper_id)
);

-- Indexes for queries
CREATE INDEX idx_alert_papers_alert ON alert_papers(alert_id, discovered_at DESC);
CREATE INDEX idx_alert_papers_paper ON alert_papers(paper_id);
CREATE INDEX idx_alert_papers_presented ON alert_papers(alert_id, presented_to_user);

-- ============================================================================
-- Table: alert_feed_queue
-- Papers waiting to appear in user's swipe feed
-- ============================================================================
CREATE TABLE alert_feed_queue (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  paper_id TEXT NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
  alert_id UUID NOT NULL REFERENCES scholar_alerts(id) ON DELETE CASCADE,

  -- Prioritization
  relevance_score FLOAT DEFAULT 0.5,
  queued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Deduplication: one entry per user-paper combination
  -- If same paper matches multiple alerts, keep highest relevance score
  PRIMARY KEY (user_id, paper_id)
);

-- Index for fetching user's queue
CREATE INDEX idx_alert_feed_queue_user_time ON alert_feed_queue(user_id, queued_at DESC);
CREATE INDEX idx_alert_feed_queue_relevance ON alert_feed_queue(user_id, relevance_score DESC);

-- ============================================================================
-- Function: Enforce alert limits based on subscription tier
-- Free users: 1 alert, Pro users: unlimited
-- ============================================================================
CREATE OR REPLACE FUNCTION check_alert_limit()
RETURNS TRIGGER AS $$
DECLARE
  active_count INTEGER;
  user_tier TEXT;
BEGIN
  -- Only check on INSERT or when activating
  IF (TG_OP = 'INSERT' OR (TG_OP = 'UPDATE' AND NEW.is_active = TRUE AND OLD.is_active = FALSE)) THEN

    -- Count active alerts for this user
    SELECT COUNT(*) INTO active_count
    FROM scholar_alerts
    WHERE user_id = NEW.user_id
      AND is_active = TRUE
      AND (TG_OP = 'UPDATE' AND id != NEW.id OR TG_OP = 'INSERT');

    -- Get user's subscription tier
    SELECT subscription_tier INTO user_tier
    FROM profiles
    WHERE user_id = NEW.user_id;

    -- Enforce limits
    IF user_tier != 'pro' AND active_count >= 1 THEN
      RAISE EXCEPTION 'Free tier limited to 1 active alert. Upgrade to Pro for unlimited alerts.'
        USING HINT = 'Disable an existing alert or upgrade your subscription';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to enforce alert limits
CREATE TRIGGER enforce_alert_limit
  BEFORE INSERT OR UPDATE ON scholar_alerts
  FOR EACH ROW
  EXECUTE FUNCTION check_alert_limit();

-- ============================================================================
-- Function: Update updated_at timestamp
-- ============================================================================
CREATE OR REPLACE FUNCTION update_scholar_alerts_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER scholar_alerts_updated_at
  BEFORE UPDATE ON scholar_alerts
  FOR EACH ROW
  EXECUTE FUNCTION update_scholar_alerts_updated_at();

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================

-- Enable RLS on all tables
ALTER TABLE scholar_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE alert_papers ENABLE ROW LEVEL SECURITY;
ALTER TABLE alert_feed_queue ENABLE ROW LEVEL SECURITY;

-- scholar_alerts policies
CREATE POLICY "Users can view their own alerts"
  ON scholar_alerts FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own alerts"
  ON scholar_alerts FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own alerts"
  ON scholar_alerts FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own alerts"
  ON scholar_alerts FOR DELETE
  USING (auth.uid() = user_id);

-- alert_papers policies (mostly backend access)
CREATE POLICY "Users can view papers from their alerts"
  ON alert_papers FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM scholar_alerts
      WHERE scholar_alerts.id = alert_papers.alert_id
        AND scholar_alerts.user_id = auth.uid()
    )
  );

-- alert_feed_queue policies
CREATE POLICY "Users can view their own feed queue"
  ON alert_feed_queue FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can remove items from their queue"
  ON alert_feed_queue FOR DELETE
  USING (auth.uid() = user_id);

-- ============================================================================
-- Comments for documentation
-- ============================================================================
COMMENT ON TABLE scholar_alerts IS 'User-configured alerts for new papers (replaces Google Scholar email alerts)';
COMMENT ON TABLE alert_papers IS 'Papers discovered by alerts, with relevance scores and presentation tracking';
COMMENT ON TABLE alert_feed_queue IS 'Papers waiting to appear in users swipe feed from their alerts';

COMMENT ON COLUMN scholar_alerts.config IS 'Alert configuration (JSONB): query, categories, author info, or seed paper ID depending on alert_type';
COMMENT ON COLUMN alert_papers.relevance_score IS 'Algorithm-specific relevance score (0-1), used for ranking in feed';
COMMENT ON COLUMN alert_feed_queue.relevance_score IS 'Combined relevance score if paper matches multiple alerts (highest score wins)';
