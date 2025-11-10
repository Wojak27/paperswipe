-- ============================================================================
-- DIAGNOSTIC AND FIX: User Creation Issue
-- Run this in Supabase Dashboard → SQL Editor
-- ============================================================================

-- ============================================================================
-- PART 1: DIAGNOSTICS
-- ============================================================================

-- Check 1: Does handle_new_user function exist?
SELECT
  'Check 1: handle_new_user function' as check_name,
  CASE
    WHEN COUNT(*) > 0 THEN '✅ EXISTS'
    ELSE '❌ MISSING'
  END as status
FROM information_schema.routines
WHERE routine_name = 'handle_new_user';

-- Check 2: Does the trigger exist?
SELECT
  'Check 2: on_auth_user_created_profile trigger' as check_name,
  CASE
    WHEN COUNT(*) > 0 THEN '✅ EXISTS'
    ELSE '❌ MISSING'
  END as status
FROM information_schema.triggers
WHERE trigger_name = 'on_auth_user_created_profile';

-- Check 3: What columns exist in profiles table?
SELECT
  'Check 3: Profiles table columns' as check_name,
  string_agg(column_name, ', ' ORDER BY ordinal_position) as columns
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'profiles';

-- Check 4: All triggers on auth.users (check order)
SELECT
  'Check 4: All triggers on auth.users' as check_name,
  string_agg(
    trigger_name || ' (' || action_timing || ')',
    ', '
    ORDER BY action_order
  ) as triggers
FROM information_schema.triggers
WHERE event_object_schema = 'auth'
  AND event_object_table = 'users';

-- Check 5: Count orphaned users
SELECT
  'Check 5: Orphaned users' as check_name,
  COUNT(*) as count
FROM auth.users au
LEFT JOIN profiles p ON p.user_id = au.id
WHERE p.user_id IS NULL;

-- ============================================================================
-- PART 2: THE FIX
-- ============================================================================

-- Step 1: Drop existing broken trigger and function
DROP TRIGGER IF EXISTS on_auth_user_created_profile ON auth.users;
DROP FUNCTION IF EXISTS handle_new_user();

-- Step 2: Create the corrected function
-- This matches the EXACT schema from your migrations
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  -- Insert profile with all columns that exist in the schema
  INSERT INTO profiles (
    user_id,
    created_at,
    seed_categories,
    display_name,
    subscription_tier,
    role
  )
  VALUES (
    NEW.id,                                         -- user_id
    NOW(),                                          -- created_at
    '{}',                                           -- seed_categories (empty array)
    NEW.raw_user_meta_data->>'display_name',      -- display_name from metadata
    'free',                                         -- subscription_tier
    'user'                                          -- role (will be updated by admin check if needed)
  )
  ON CONFLICT (user_id) DO NOTHING;  -- Prevent duplicate inserts

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Step 3: Create the trigger to fire BEFORE other triggers
CREATE TRIGGER on_auth_user_created_profile
  BEFORE INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION handle_new_user();

-- Step 4: Backfill profiles for existing users without them
INSERT INTO profiles (
  user_id,
  created_at,
  seed_categories,
  display_name,
  subscription_tier,
  role
)
SELECT
  au.id,
  au.created_at,
  '{}',
  au.raw_user_meta_data->>'display_name',
  'free',
  'user'
FROM auth.users au
LEFT JOIN profiles p ON p.user_id = au.id
WHERE p.user_id IS NULL
ON CONFLICT (user_id) DO NOTHING;

-- ============================================================================
-- PART 3: VERIFY THE FIX
-- ============================================================================

-- Verification query
DO $$
DECLARE
  orphaned_count INTEGER;
  total_users INTEGER;
  total_profiles INTEGER;
  has_function BOOLEAN;
  has_trigger BOOLEAN;
BEGIN
  -- Count orphaned users
  SELECT COUNT(*) INTO orphaned_count
  FROM auth.users au
  LEFT JOIN profiles p ON p.user_id = au.id
  WHERE p.user_id IS NULL;

  -- Count totals
  SELECT COUNT(*) INTO total_users FROM auth.users;
  SELECT COUNT(*) INTO total_profiles FROM profiles;

  -- Check function exists
  SELECT COUNT(*) > 0 INTO has_function
  FROM information_schema.routines
  WHERE routine_name = 'handle_new_user';

  -- Check trigger exists
  SELECT COUNT(*) > 0 INTO has_trigger
  FROM information_schema.triggers
  WHERE trigger_name = 'on_auth_user_created_profile';

  -- Display results
  RAISE NOTICE '========================================';
  RAISE NOTICE 'FIX VERIFICATION RESULTS';
  RAISE NOTICE '========================================';
  RAISE NOTICE 'Function installed: %', CASE WHEN has_function THEN '✅ YES' ELSE '❌ NO' END;
  RAISE NOTICE 'Trigger installed: %', CASE WHEN has_trigger THEN '✅ YES' ELSE '❌ NO' END;
  RAISE NOTICE 'Total users: %', total_users;
  RAISE NOTICE 'Total profiles: %', total_profiles;
  RAISE NOTICE 'Orphaned users: % (should be 0)', orphaned_count;
  RAISE NOTICE '';

  IF has_function AND has_trigger AND orphaned_count = 0 THEN
    RAISE NOTICE '✅ SUCCESS! New users can now be created.';
  ELSE
    RAISE NOTICE '⚠️  WARNING: Fix may not be complete. Check above.';
  END IF;

  RAISE NOTICE '========================================';
END $$;

-- Final success message
SELECT
  '✅ Script completed!' as status,
  'Try creating a new user now' as next_step;
