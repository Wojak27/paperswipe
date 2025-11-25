-- Simple trigger test with visible output

-- First, let's see current counts
SELECT
  'Before test' as status,
  (SELECT COUNT(*) FROM auth.users) as users,
  (SELECT COUNT(*) FROM profiles) as profiles,
  (SELECT COUNT(*) FROM user_email_preferences) as email_prefs;

-- Create a test user
INSERT INTO auth.users (
  id,
  instance_id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  created_at,
  updated_at
) VALUES (
  '00000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000000',
  'authenticated',
  'authenticated',
  'trigger-test@example.com',
  '$2a$10$abcdefghijklmnopqrstuv',
  NOW(),
  NOW(),
  NOW()
)
ON CONFLICT (id) DO NOTHING;

-- Check if profile and preferences were created
SELECT
  'After test' as status,
  (SELECT COUNT(*) FROM auth.users WHERE id = '00000000-0000-0000-0000-000000000001') as users,
  (SELECT COUNT(*) FROM profiles WHERE user_id = '00000000-0000-0000-0000-000000000001') as profiles,
  (SELECT COUNT(*) FROM user_email_preferences WHERE user_id = '00000000-0000-0000-0000-000000000001') as email_prefs;

-- Show what was created
SELECT 'Profile data:' as info;
SELECT user_id, display_name, role, created_at
FROM profiles
WHERE user_id = '00000000-0000-0000-0000-000000000001';

SELECT 'Email preferences data:' as info;
SELECT user_id, subscribed_to_recommendations, created_at
FROM user_email_preferences
WHERE user_id = '00000000-0000-0000-0000-000000000001';

-- Clean up
DELETE FROM auth.users WHERE id = '00000000-0000-0000-0000-000000000001';

-- Final check
SELECT
  'After cleanup' as status,
  (SELECT COUNT(*) FROM profiles WHERE user_id = '00000000-0000-0000-0000-000000000001') as profiles_remaining,
  (SELECT COUNT(*) FROM user_email_preferences WHERE user_id = '00000000-0000-0000-0000-000000000001') as prefs_remaining;
