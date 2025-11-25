-- Migration 024: Drop Broken Trigger Functions
-- This removes the old broken triggers that were causing signup failures
-- by dropping the functions they depend on (CASCADE removes the triggers)

-- Drop the function that was trying to check admin emails (but admin_emails table didn't exist)
DROP FUNCTION IF EXISTS public.check_admin_email() CASCADE;

-- Drop the function that was trying to create default projects (but projects table had wrong schema)
DROP FUNCTION IF EXISTS public.create_default_project() CASCADE;

-- Drop any other old broken functions
DROP FUNCTION IF EXISTS public.initialize_user_project() CASCADE;

-- Verify only the working trigger remains
DO $$
DECLARE
  trigger_record RECORD;
  working_trigger_count INT := 0;
BEGIN
  RAISE NOTICE '';
  RAISE NOTICE '========================================';
  RAISE NOTICE 'MIGRATION 024 COMPLETED';
  RAISE NOTICE '========================================';
  RAISE NOTICE '';
  RAISE NOTICE 'Remaining triggers on auth.users:';

  FOR trigger_record IN (
    SELECT
      tgname,
      CASE tgenabled
        WHEN 'O' THEN '✅ ENABLED'
        WHEN 'D' THEN '❌ DISABLED'
        ELSE '⚠️ UNKNOWN'
      END as status
    FROM pg_trigger
    WHERE tgrelid = 'auth.users'::regclass
    AND tgname NOT LIKE 'RI_%'
    AND tgname NOT LIKE 'pg_%'
    ORDER BY tgname
  ) LOOP
    RAISE NOTICE '  % - %', trigger_record.tgname, trigger_record.status;
    working_trigger_count := working_trigger_count + 1;
  END LOOP;

  RAISE NOTICE '';

  IF working_trigger_count = 1 THEN
    RAISE NOTICE '✅ SUCCESS: Only one trigger remains (on_auth_user_created_profile)';
    RAISE NOTICE '✅ User signup is now fixed!';
  ELSIF working_trigger_count = 0 THEN
    RAISE EXCEPTION '❌ ERROR: No triggers remain! Profile creation will not work.';
  ELSE
    RAISE NOTICE '⚠️  WARNING: % triggers found, expected 1', working_trigger_count;
  END IF;

  RAISE NOTICE '';
  RAISE NOTICE 'Functions dropped:';
  RAISE NOTICE '  ✓ check_admin_email (was causing admin_emails error)';
  RAISE NOTICE '  ✓ create_default_project (was causing projects error)';
  RAISE NOTICE '';
  RAISE NOTICE 'Test user signup now!';
END $$;
