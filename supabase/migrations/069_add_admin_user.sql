-- Migration 069: Add Admin User
-- Creates admin user wojaczek27@gmail.com with pro status

-- Add to admin_emails whitelist (for auto-promotion on future signups)
INSERT INTO admin_emails (email)
VALUES ('wojaczek27@gmail.com')
ON CONFLICT (email) DO NOTHING;

-- If user already exists, update their profile to admin + pro
UPDATE profiles
SET
  role = 'admin',
  subscription_tier = 'pro'
WHERE user_id IN (
  SELECT id FROM auth.users WHERE email = 'wojaczek27@gmail.com'
);
