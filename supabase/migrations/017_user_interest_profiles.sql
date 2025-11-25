-- User Interest Profiles for Personalized Email Campaigns
-- Stores LLM-generated user research interests for targeted recommendations

-- User interest profiles table
CREATE TABLE IF NOT EXISTS user_interest_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,

  -- LLM-generated interests
  interests JSONB DEFAULT '[]'::jsonb, -- ["machine learning", "computer vision", etc.]
  keywords TEXT[] DEFAULT '{}',
  preferred_categories TEXT[] DEFAULT '{}',
  research_focus TEXT, -- LLM-generated summary of user's research focus

  -- Metadata
  last_analyzed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  total_papers_analyzed INTEGER DEFAULT 0,
  confidence_score DECIMAL(3,2), -- 0.00 to 1.00, how confident we are about the profile

  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Campaign execution tracking
CREATE TABLE IF NOT EXISTS campaign_executions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  campaign_id UUID REFERENCES email_campaigns(id) ON DELETE CASCADE,

  -- Execution details
  started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  completed_at TIMESTAMP WITH TIME ZONE,
  status VARCHAR(50) NOT NULL DEFAULT 'running', -- 'running', 'completed', 'failed', 'cancelled'

  -- Stats
  users_targeted INTEGER DEFAULT 0,
  emails_queued INTEGER DEFAULT 0,
  emails_sent INTEGER DEFAULT 0,
  emails_failed INTEGER DEFAULT 0,

  -- Error tracking
  error_message TEXT,

  -- LLM usage tracking
  llm_calls INTEGER DEFAULT 0,
  llm_tokens_used INTEGER DEFAULT 0,
  llm_cost_usd DECIMAL(10,4) DEFAULT 0.00
);

-- Email queue for batch processing
CREATE TABLE IF NOT EXISTS email_queue (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  campaign_execution_id UUID REFERENCES campaign_executions(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Email content
  recipient_email VARCHAR(255) NOT NULL,
  subject VARCHAR(500) NOT NULL,
  html_content TEXT NOT NULL,
  text_content TEXT,

  -- Status
  status VARCHAR(50) NOT NULL DEFAULT 'pending', -- 'pending', 'sending', 'sent', 'failed'
  priority INTEGER DEFAULT 5, -- 1-10, lower = higher priority

  -- Scheduling
  scheduled_for TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  sent_at TIMESTAMP WITH TIME ZONE,

  -- Error handling
  retry_count INTEGER DEFAULT 0,
  max_retries INTEGER DEFAULT 3,
  last_error TEXT,

  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX idx_user_interest_profiles_updated ON user_interest_profiles(updated_at);
CREATE INDEX idx_campaign_executions_campaign ON campaign_executions(campaign_id);
CREATE INDEX idx_campaign_executions_status ON campaign_executions(status);
CREATE INDEX idx_email_queue_status ON email_queue(status);
CREATE INDEX idx_email_queue_scheduled ON email_queue(scheduled_for) WHERE status = 'pending';
CREATE INDEX idx_email_queue_campaign_exec ON email_queue(campaign_execution_id);

-- Row Level Security
ALTER TABLE user_interest_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaign_executions ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_queue ENABLE ROW LEVEL SECURITY;

-- Users can view their own interest profile
CREATE POLICY "Users can view their own interest profile"
  ON user_interest_profiles FOR SELECT
  USING (user_id = auth.uid());

-- Admins can view all interest profiles
CREATE POLICY "Admins can view all interest profiles"
  ON user_interest_profiles FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.user_id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

-- Admins can manage interest profiles
CREATE POLICY "Admins can manage interest profiles"
  ON user_interest_profiles FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.user_id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

-- Admins can view campaign executions
CREATE POLICY "Admins can view campaign executions"
  ON campaign_executions FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.user_id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

-- Admins can manage campaign executions
CREATE POLICY "Admins can manage campaign executions"
  ON campaign_executions FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.user_id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

-- Admins only can view email queue
CREATE POLICY "Admins can view email queue"
  ON email_queue FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.user_id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

-- Function to update user_interest_profiles updated_at
CREATE OR REPLACE FUNCTION update_user_interest_profile_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_user_interest_profile_timestamp_trigger
BEFORE UPDATE ON user_interest_profiles
FOR EACH ROW
EXECUTE FUNCTION update_user_interest_profile_timestamp();

COMMENT ON TABLE user_interest_profiles IS 'LLM-generated user research interest profiles for personalized email campaigns';
COMMENT ON TABLE campaign_executions IS 'Tracks execution of email campaigns with stats and LLM usage';
COMMENT ON TABLE email_queue IS 'Queue for batch processing of campaign emails with retry logic';
