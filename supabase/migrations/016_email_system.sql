-- Email System for Admin Panel
-- Manages email campaigns, templates, logs, and user preferences

-- Email Templates Table
CREATE TABLE IF NOT EXISTS email_templates (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) NOT NULL,
  subject VARCHAR(500) NOT NULL,
  html_content TEXT NOT NULL,
  text_content TEXT,
  template_type VARCHAR(50) NOT NULL, -- 'campaign', 'support', 'transactional', 'recommendation'
  variables JSONB DEFAULT '[]'::jsonb, -- Array of variable names like ["user_name", "paper_title"]
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_by UUID REFERENCES auth.users(id),
  is_active BOOLEAN DEFAULT true
);

-- Email Campaigns Table
CREATE TABLE IF NOT EXISTS email_campaigns (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) NOT NULL,
  template_id UUID REFERENCES email_templates(id),
  subject VARCHAR(500) NOT NULL,
  from_email VARCHAR(255) NOT NULL DEFAULT 'noreply@paperswipe.com',
  from_name VARCHAR(255) NOT NULL DEFAULT 'PaperSwipe',
  status VARCHAR(50) NOT NULL DEFAULT 'draft', -- 'draft', 'scheduled', 'sending', 'sent', 'cancelled'

  -- Targeting
  target_audience JSONB DEFAULT '{}'::jsonb, -- Criteria for who receives this
  recipient_count INTEGER DEFAULT 0,

  -- Scheduling
  scheduled_at TIMESTAMP WITH TIME ZONE,
  sent_at TIMESTAMP WITH TIME ZONE,

  -- Analytics
  emails_sent INTEGER DEFAULT 0,
  emails_delivered INTEGER DEFAULT 0,
  emails_opened INTEGER DEFAULT 0,
  emails_clicked INTEGER DEFAULT 0,
  emails_bounced INTEGER DEFAULT 0,
  emails_unsubscribed INTEGER DEFAULT 0,

  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_by UUID REFERENCES auth.users(id),
  notes TEXT
);

-- Email Logs Table (for tracking individual emails)
CREATE TABLE IF NOT EXISTS email_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  campaign_id UUID REFERENCES email_campaigns(id),
  user_id UUID REFERENCES auth.users(id),
  recipient_email VARCHAR(255) NOT NULL,

  -- Email details
  subject VARCHAR(500) NOT NULL,
  template_id UUID REFERENCES email_templates(id),

  -- Status tracking
  status VARCHAR(50) NOT NULL DEFAULT 'pending', -- 'pending', 'sent', 'delivered', 'opened', 'clicked', 'bounced', 'failed'

  -- Engagement tracking
  sent_at TIMESTAMP WITH TIME ZONE,
  delivered_at TIMESTAMP WITH TIME ZONE,
  opened_at TIMESTAMP WITH TIME ZONE,
  clicked_at TIMESTAMP WITH TIME ZONE,
  bounced_at TIMESTAMP WITH TIME ZONE,

  -- Error handling
  error_message TEXT,
  retry_count INTEGER DEFAULT 0,

  -- External provider tracking
  provider_message_id VARCHAR(255), -- ID from Loops/Resend/SendGrid

  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- User Email Preferences (extends existing user_preferences if needed)
CREATE TABLE IF NOT EXISTS user_email_preferences (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id),

  -- Subscription preferences
  subscribed_to_newsletters BOOLEAN DEFAULT true,
  subscribed_to_recommendations BOOLEAN DEFAULT true,
  subscribed_to_product_updates BOOLEAN DEFAULT true,
  subscribed_to_research_highlights BOOLEAN DEFAULT true,

  -- Frequency preferences
  email_frequency VARCHAR(50) DEFAULT 'weekly', -- 'daily', 'weekly', 'monthly', 'never'
  recommended_papers_frequency VARCHAR(50) DEFAULT 'weekly',

  -- Unsubscribe tracking
  unsubscribed_at TIMESTAMP WITH TIME ZONE,
  unsubscribe_reason TEXT,

  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Support Tickets Table (for email-based support)
CREATE TABLE IF NOT EXISTS support_tickets (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES auth.users(id),
  email VARCHAR(255) NOT NULL,
  subject VARCHAR(500) NOT NULL,
  message TEXT NOT NULL,

  -- Status
  status VARCHAR(50) NOT NULL DEFAULT 'open', -- 'open', 'in_progress', 'resolved', 'closed'
  priority VARCHAR(50) DEFAULT 'medium', -- 'low', 'medium', 'high', 'urgent'

  -- Assignment
  assigned_to UUID REFERENCES auth.users(id),

  -- Tracking
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  resolved_at TIMESTAMP WITH TIME ZONE,

  -- Metadata
  category VARCHAR(100), -- 'technical', 'billing', 'feature_request', 'bug', 'other'
  tags TEXT[]
);

-- Support Ticket Replies
CREATE TABLE IF NOT EXISTS support_ticket_replies (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ticket_id UUID REFERENCES support_tickets(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id),
  message TEXT NOT NULL,
  is_staff_reply BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX idx_email_logs_campaign ON email_logs(campaign_id);
CREATE INDEX idx_email_logs_user ON email_logs(user_id);
CREATE INDEX idx_email_logs_status ON email_logs(status);
CREATE INDEX idx_email_logs_sent_at ON email_logs(sent_at);
CREATE INDEX idx_email_campaigns_status ON email_campaigns(status);
CREATE INDEX idx_email_campaigns_scheduled ON email_campaigns(scheduled_at) WHERE status = 'scheduled';
CREATE INDEX idx_support_tickets_user ON support_tickets(user_id);
CREATE INDEX idx_support_tickets_status ON support_tickets(status);
CREATE INDEX idx_support_tickets_assigned ON support_tickets(assigned_to);
CREATE INDEX idx_support_ticket_replies_ticket ON support_ticket_replies(ticket_id);

-- Row Level Security (RLS) Policies

-- Email Templates: Only admins can manage
ALTER TABLE email_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view email templates"
  ON email_templates FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.user_id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

CREATE POLICY "Admins can create email templates"
  ON email_templates FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.user_id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

CREATE POLICY "Admins can update email templates"
  ON email_templates FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.user_id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

-- Email Campaigns: Only admins can manage
ALTER TABLE email_campaigns ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view email campaigns"
  ON email_campaigns FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.user_id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

CREATE POLICY "Admins can create email campaigns"
  ON email_campaigns FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.user_id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

CREATE POLICY "Admins can update email campaigns"
  ON email_campaigns FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.user_id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

-- Email Logs: Admins can view all, users can view their own
ALTER TABLE email_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own email logs"
  ON email_logs FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "Admins can view all email logs"
  ON email_logs FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.user_id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

-- User Email Preferences: Users can manage their own
ALTER TABLE user_email_preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own email preferences"
  ON user_email_preferences FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "Users can update their own email preferences"
  ON user_email_preferences FOR UPDATE
  USING (user_id = auth.uid());

CREATE POLICY "Users can insert their own email preferences"
  ON user_email_preferences FOR INSERT
  WITH CHECK (user_id = auth.uid());

-- Support Tickets: Users can view/create their own, admins can view all
ALTER TABLE support_tickets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own support tickets"
  ON support_tickets FOR SELECT
  USING (user_id = auth.uid() OR email = (SELECT email FROM auth.users WHERE id = auth.uid()));

CREATE POLICY "Admins can view all support tickets"
  ON support_tickets FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.user_id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

CREATE POLICY "Users can create support tickets"
  ON support_tickets FOR INSERT
  WITH CHECK (user_id = auth.uid() OR auth.uid() IS NOT NULL);

CREATE POLICY "Admins can update support tickets"
  ON support_tickets FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.user_id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

-- Support Ticket Replies: Users and admins can reply to relevant tickets
ALTER TABLE support_ticket_replies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view replies to their tickets"
  ON support_ticket_replies FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM support_tickets
      WHERE support_tickets.id = ticket_id
      AND (support_tickets.user_id = auth.uid() OR support_tickets.email = (SELECT email FROM auth.users WHERE id = auth.uid()))
    )
  );

CREATE POLICY "Admins can view all replies"
  ON support_ticket_replies FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.user_id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

CREATE POLICY "Users can reply to their own tickets"
  ON support_ticket_replies FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM support_tickets
      WHERE support_tickets.id = ticket_id
      AND support_tickets.user_id = auth.uid()
    )
  );

CREATE POLICY "Admins can reply to any ticket"
  ON support_ticket_replies FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.user_id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

-- Functions for analytics and automation

-- Function to update campaign analytics
CREATE OR REPLACE FUNCTION update_campaign_analytics()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' OR TG_OP = 'UPDATE' THEN
    UPDATE email_campaigns
    SET
      emails_sent = (SELECT COUNT(*) FROM email_logs WHERE campaign_id = NEW.campaign_id AND status != 'pending'),
      emails_delivered = (SELECT COUNT(*) FROM email_logs WHERE campaign_id = NEW.campaign_id AND delivered_at IS NOT NULL),
      emails_opened = (SELECT COUNT(*) FROM email_logs WHERE campaign_id = NEW.campaign_id AND opened_at IS NOT NULL),
      emails_clicked = (SELECT COUNT(*) FROM email_logs WHERE campaign_id = NEW.campaign_id AND clicked_at IS NOT NULL),
      emails_bounced = (SELECT COUNT(*) FROM email_logs WHERE campaign_id = NEW.campaign_id AND status = 'bounced'),
      updated_at = NOW()
    WHERE id = NEW.campaign_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_campaign_analytics_trigger
AFTER INSERT OR UPDATE ON email_logs
FOR EACH ROW
WHEN (NEW.campaign_id IS NOT NULL)
EXECUTE FUNCTION update_campaign_analytics();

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

CREATE TRIGGER create_email_preferences_trigger
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION create_email_preferences_for_new_user();

-- Add some default email templates
INSERT INTO email_templates (name, subject, html_content, text_content, template_type, variables) VALUES
(
  'Welcome Email',
  'Welcome to PaperSwipe! 🎉',
  '<html><body><h1>Welcome {{user_name}}!</h1><p>Thanks for joining PaperSwipe. Start discovering amazing research papers today.</p><p><a href="{{app_url}}/deck">Start Swiping</a></p></body></html>',
  'Welcome {{user_name}}! Thanks for joining PaperSwipe. Start discovering amazing research papers today. Visit {{app_url}}/deck',
  'transactional',
  '["user_name", "app_url"]'::jsonb
),
(
  'Weekly Recommendations',
  'Your Weekly Paper Recommendations 📚',
  '<html><body><h1>Hi {{user_name}}!</h1><p>Here are your personalized paper recommendations this week:</p>{{paper_list}}<p><a href="{{app_url}}/deck">View More</a></p></body></html>',
  'Hi {{user_name}}! Here are your personalized paper recommendations this week: {{paper_list}}. Visit {{app_url}}/deck for more.',
  'recommendation',
  '["user_name", "paper_list", "app_url"]'::jsonb
),
(
  'Support Reply',
  'Re: {{ticket_subject}}',
  '<html><body><h2>Support Team Response</h2><p>{{message}}</p><p>Best regards,<br/>PaperSwipe Support Team</p></body></html>',
  'Support Team Response: {{message}}. Best regards, PaperSwipe Support Team',
  'support',
  '["ticket_subject", "message"]'::jsonb
);

COMMENT ON TABLE email_templates IS 'Reusable email templates for campaigns and transactional emails';
COMMENT ON TABLE email_campaigns IS 'Email marketing campaigns with scheduling and analytics';
COMMENT ON TABLE email_logs IS 'Individual email delivery tracking and engagement metrics';
COMMENT ON TABLE user_email_preferences IS 'User preferences for email subscriptions and frequency';
COMMENT ON TABLE support_tickets IS 'Customer support ticket system';
COMMENT ON TABLE support_ticket_replies IS 'Replies to support tickets from users and staff';
