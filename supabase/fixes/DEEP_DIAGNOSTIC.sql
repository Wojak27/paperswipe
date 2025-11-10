-- ============================================================================
-- DEEP DIAGNOSTIC: Find the Exact Error
-- Run this in Supabase Dashboard → SQL Editor
-- ============================================================================

-- Step 1: Check EXACT columns in profiles table
SELECT
  column_name,
  data_type,
  is_nullable,
  column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'profiles'
ORDER BY ordinal_position;

-- Step 2: Check all triggers on auth.users and their definitions
SELECT
  trigger_name,
  action_timing,
  event_manipulation,
  action_order,
  action_statement
FROM information_schema.triggers
WHERE event_object_schema = 'auth'
  AND event_object_table = 'users'
ORDER BY action_order;

-- Step 3: Get the actual function definition if it exists
SELECT
  routine_name,
  routine_definition
FROM information_schema.routines
WHERE routine_name = 'handle_new_user';

-- Step 4: Test creating a profile manually to see what fails
-- This will show us the exact error
DO $$
DECLARE
  test_user_id UUID := gen_random_uuid();
BEGIN
  RAISE NOTICE 'Attempting to insert test profile...';

  BEGIN
    INSERT INTO profiles (
      user_id,
      created_at,
      seed_categories,
      display_name,
      subscription_tier,
      role
    )
    VALUES (
      test_user_id,
      NOW(),
      '{}',
      'test',
      'free',
      'user'
    );

    RAISE NOTICE '✅ SUCCESS: Test profile inserted!';

    -- Clean up test data
    DELETE FROM profiles WHERE user_id = test_user_id;
    RAISE NOTICE '✅ Test profile cleaned up';

  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE '❌ ERROR inserting profile: %', SQLERRM;
    RAISE NOTICE 'Error detail: %', SQLSTATE;
  END;
END $$;

-- Step 5: Check if there are any constraints that might be failing
SELECT
  con.conname as constraint_name,
  con.contype as constraint_type,
  pg_get_constraintdef(con.oid) as constraint_definition
FROM pg_constraint con
JOIN pg_class rel ON rel.oid = con.conrelid
JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
WHERE rel.relname = 'profiles'
  AND nsp.nspname = 'public';

-- Step 6: Check if feed_mode column exists (from migration 007)
SELECT
  CASE
    WHEN COUNT(*) > 0 THEN '✅ feed_mode column EXISTS'
    ELSE '❌ feed_mode column MISSING'
  END as feed_mode_status
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'profiles'
  AND column_name = 'feed_mode';

-- Step 7: List ALL functions that reference profiles table
SELECT
  routine_name,
  routine_type
FROM information_schema.routines
WHERE routine_definition LIKE '%profiles%'
  AND routine_schema = 'public'
ORDER BY routine_name;
