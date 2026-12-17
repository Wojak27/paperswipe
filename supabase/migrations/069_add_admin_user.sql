-- Migration 069: Add Admin User
--
-- Intentionally a no-op so no personal email is committed to the repo.
-- To grant admin to your own account after applying migrations, run this
-- once in the Supabase SQL editor (replace the email):
--
--   INSERT INTO admin_emails (email)
--   VALUES ('you@example.com')
--   ON CONFLICT (email) DO NOTHING;
--
--   UPDATE profiles
--   SET role = 'admin', subscription_tier = 'pro'
--   WHERE user_id IN (
--     SELECT id FROM auth.users WHERE email = 'you@example.com'
--   );

SELECT 1;
