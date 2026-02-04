-- Function to atomically increment a campaign stat field
-- Used by Resend webhook handler to track email engagement

CREATE OR REPLACE FUNCTION increment_campaign_stat(
  p_campaign_id UUID,
  p_field TEXT
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF p_field NOT IN ('emails_opened', 'emails_clicked', 'emails_bounced', 'emails_unsubscribed') THEN
    RAISE EXCEPTION 'Invalid field: %', p_field;
  END IF;

  EXECUTE format(
    'UPDATE email_campaigns SET %I = COALESCE(%I, 0) + 1 WHERE id = $1',
    p_field, p_field
  ) USING p_campaign_id;
END;
$$;
