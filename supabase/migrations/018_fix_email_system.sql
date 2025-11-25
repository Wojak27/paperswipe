-- Fix and complete email system setup
-- This migration safely completes the email system setup, skipping existing objects

-- Function to auto-create email preferences for new users
CREATE OR REPLACE FUNCTION create_email_preferences_for_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO user_email_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Drop and recreate trigger to ensure it works
DROP TRIGGER IF EXISTS create_email_preferences_trigger ON auth.users;

CREATE TRIGGER create_email_preferences_trigger
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION create_email_preferences_for_new_user();

-- Create user_interest_profiles table if not exists
CREATE TABLE IF NOT EXISTS user_interest_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  interests JSONB DEFAULT '[]'::jsonb,
  keywords TEXT[] DEFAULT '{}',
  preferred_categories TEXT[] DEFAULT '{}',
  research_focus TEXT,
  last_analyzed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  total_papers_analyzed INTEGER DEFAULT 0,
  confidence_score DECIMAL(3,2),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create campaign_executions table if not exists
CREATE TABLE IF NOT EXISTS campaign_executions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  campaign_id UUID REFERENCES email_campaigns(id) ON DELETE CASCADE,
  started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  completed_at TIMESTAMP WITH TIME ZONE,
  status VARCHAR(50) NOT NULL DEFAULT 'running',
  users_targeted INTEGER DEFAULT 0,
  emails_queued INTEGER DEFAULT 0,
  emails_sent INTEGER DEFAULT 0,
  emails_failed INTEGER DEFAULT 0,
  error_message TEXT,
  llm_calls INTEGER DEFAULT 0,
  llm_tokens_used INTEGER DEFAULT 0,
  llm_cost_usd DECIMAL(10,4) DEFAULT 0.00
);

-- Create email_queue table if not exists
CREATE TABLE IF NOT EXISTS email_queue (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  campaign_execution_id UUID REFERENCES campaign_executions(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  recipient_email VARCHAR(255) NOT NULL,
  subject VARCHAR(500) NOT NULL,
  html_content TEXT NOT NULL,
  text_content TEXT,
  status VARCHAR(50) NOT NULL DEFAULT 'pending',
  priority INTEGER DEFAULT 5,
  scheduled_for TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  sent_at TIMESTAMP WITH TIME ZONE,
  retry_count INTEGER DEFAULT 0,
  max_retries INTEGER DEFAULT 3,
  last_error TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for new tables (using IF NOT EXISTS pattern)
CREATE INDEX IF NOT EXISTS idx_user_interest_profiles_updated ON user_interest_profiles(updated_at);
CREATE INDEX IF NOT EXISTS idx_campaign_executions_campaign ON campaign_executions(campaign_id);
CREATE INDEX IF NOT EXISTS idx_campaign_executions_status ON campaign_executions(status);
CREATE INDEX IF NOT EXISTS idx_email_queue_status ON email_queue(status);
CREATE INDEX IF NOT EXISTS idx_email_queue_scheduled ON email_queue(scheduled_for) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_email_queue_campaign_exec ON email_queue(campaign_execution_id);

-- Enable RLS on new tables
ALTER TABLE user_interest_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaign_executions ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_queue ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist (to avoid conflicts)
DROP POLICY IF EXISTS "Users can view their own interest profile" ON user_interest_profiles;
DROP POLICY IF EXISTS "Admins can view all interest profiles" ON user_interest_profiles;
DROP POLICY IF EXISTS "Admins can manage interest profiles" ON user_interest_profiles;
DROP POLICY IF EXISTS "Admins can view campaign executions" ON campaign_executions;
DROP POLICY IF EXISTS "Admins can manage campaign executions" ON campaign_executions;
DROP POLICY IF EXISTS "Admins can view email queue" ON email_queue;

-- Create RLS policies for user_interest_profiles
CREATE POLICY "Users can view their own interest profile"
  ON user_interest_profiles FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "Admins can view all interest profiles"
  ON user_interest_profiles FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.user_id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

CREATE POLICY "Admins can manage interest profiles"
  ON user_interest_profiles FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.user_id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

-- Create RLS policies for campaign_executions
CREATE POLICY "Admins can view campaign executions"
  ON campaign_executions FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.user_id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

CREATE POLICY "Admins can manage campaign executions"
  ON campaign_executions FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.user_id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

-- Create RLS policies for email_queue
CREATE POLICY "Admins can view email queue"
  ON email_queue FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.user_id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

-- Create trigger for updating user_interest_profiles timestamp
DROP TRIGGER IF EXISTS update_user_interest_profile_timestamp_trigger ON user_interest_profiles;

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

-- Add comments
COMMENT ON TABLE user_interest_profiles IS 'LLM-generated user research interest profiles for personalized email campaigns';
COMMENT ON TABLE campaign_executions IS 'Tracks execution of email campaigns with stats and LLM usage';
COMMENT ON TABLE email_queue IS 'Queue for batch processing of campaign emails with retry logic';
