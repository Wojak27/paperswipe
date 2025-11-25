-- Fix email system migration - only create what's missing
-- Run this in Supabase SQL Editor if you get "already exists" errors

-- Create indexes only if they don't exist
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_email_logs_campaign') THEN
        CREATE INDEX idx_email_logs_campaign ON email_logs(campaign_id);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_email_logs_user') THEN
        CREATE INDEX idx_email_logs_user ON email_logs(user_id);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_email_logs_status') THEN
        CREATE INDEX idx_email_logs_status ON email_logs(status);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_email_logs_sent_at') THEN
        CREATE INDEX idx_email_logs_sent_at ON email_logs(sent_at);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_email_campaigns_status') THEN
        CREATE INDEX idx_email_campaigns_status ON email_campaigns(status);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_email_campaigns_scheduled') THEN
        CREATE INDEX idx_email_campaigns_scheduled ON email_campaigns(scheduled_at) WHERE status = 'scheduled';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_support_tickets_user') THEN
        CREATE INDEX idx_support_tickets_user ON support_tickets(user_id);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_support_tickets_status') THEN
        CREATE INDEX idx_support_tickets_status ON support_tickets(status);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_support_tickets_assigned') THEN
        CREATE INDEX idx_support_tickets_assigned ON support_tickets(assigned_to);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_support_ticket_replies_ticket') THEN
        CREATE INDEX idx_support_ticket_replies_ticket ON support_ticket_replies(ticket_id);
    END IF;
END $$;

-- Ensure the trigger exists for creating email preferences
DROP TRIGGER IF EXISTS create_email_preferences_trigger ON auth.users;

CREATE OR REPLACE FUNCTION create_email_preferences_for_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO user_email_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER create_email_preferences_trigger
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION create_email_preferences_for_new_user();

-- Now apply the second migration (user interest profiles)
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

-- Create indexes for new tables
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_user_interest_profiles_updated') THEN
        CREATE INDEX idx_user_interest_profiles_updated ON user_interest_profiles(updated_at);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_campaign_executions_campaign') THEN
        CREATE INDEX idx_campaign_executions_campaign ON campaign_executions(campaign_id);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_campaign_executions_status') THEN
        CREATE INDEX idx_campaign_executions_status ON campaign_executions(status);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_email_queue_status') THEN
        CREATE INDEX idx_email_queue_status ON email_queue(status);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_email_queue_scheduled') THEN
        CREATE INDEX idx_email_queue_scheduled ON email_queue(scheduled_for) WHERE status = 'pending';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_email_queue_campaign_exec') THEN
        CREATE INDEX idx_email_queue_campaign_exec ON email_queue(campaign_execution_id);
    END IF;
END $$;

-- Enable RLS on new tables
ALTER TABLE user_interest_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaign_executions ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_queue ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Users can view their own interest profile" ON user_interest_profiles;
DROP POLICY IF EXISTS "Admins can view all interest profiles" ON user_interest_profiles;
DROP POLICY IF EXISTS "Admins can manage interest profiles" ON user_interest_profiles;
DROP POLICY IF EXISTS "Admins can view campaign executions" ON campaign_executions;
DROP POLICY IF EXISTS "Admins can manage campaign executions" ON campaign_executions;
DROP POLICY IF EXISTS "Admins can view email queue" ON email_queue;

-- Create RLS policies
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

-- Success message
DO $$
BEGIN
  RAISE NOTICE 'Email campaign system setup complete!';
  RAISE NOTICE 'Tables created: user_interest_profiles, campaign_executions, email_queue';
  RAISE NOTICE 'Trigger configured: Auto-create email preferences for new users';
END $$;
