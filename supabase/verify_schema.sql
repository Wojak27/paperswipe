-- Quick verification script to check if migration was applied successfully

-- Check if profiles table exists
DO $$
DECLARE
  table_exists BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public'
    AND table_name = 'profiles'
  ) INTO table_exists;

  IF table_exists THEN
    RAISE NOTICE '✓ profiles table EXISTS';
  ELSE
    RAISE NOTICE '✗ profiles table MISSING';
  END IF;
END $$;

-- Check if trigger exists
DO $$
DECLARE
  trigger_exists BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'create_profile_trigger'
  ) INTO trigger_exists;

  IF trigger_exists THEN
    RAISE NOTICE '✓ create_profile_trigger EXISTS';
  ELSE
    RAISE NOTICE '✗ create_profile_trigger MISSING';
  END IF;
END $$;

-- Check if email_preferences trigger exists
DO $$
DECLARE
  trigger_exists BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'create_email_preferences_trigger'
  ) INTO trigger_exists;

  IF trigger_exists THEN
    RAISE NOTICE '✓ create_email_preferences_trigger EXISTS';
  ELSE
    RAISE NOTICE '✗ create_email_preferences_trigger MISSING';
  END IF;
END $$;

-- Show all tables in public schema
SELECT 'Tables in public schema:' as info;
SELECT tablename
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;

-- Check if there are any users without profiles
SELECT
  COUNT(*) as users_without_profiles,
  'Users missing profiles' as description
FROM auth.users u
WHERE NOT EXISTS (
  SELECT 1 FROM profiles p WHERE p.user_id = u.id
);

-- Show profile count vs user count
SELECT
  (SELECT COUNT(*) FROM auth.users) as total_users,
  (SELECT COUNT(*) FROM profiles) as total_profiles,
  'User vs Profile count' as description;
