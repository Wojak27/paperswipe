-- Migration 021 v2: Fix Conflicting User Creation Triggers
-- Strategy: Drop the old functions, which will cascade-remove their triggers
-- Then create new unified function

-- Drop old functions (this will cascade and remove associated triggers)
DROP FUNCTION IF EXISTS public.handle_new_user() CASCADE;

-- The CASCADE will automatically drop these old triggers:
-- - on_auth_user_created_check_admin
-- - on_auth_user_created_profile
-- - on_auth_user_created_project

-- Also drop our conflicting functions from migration 020
DROP FUNCTION IF EXISTS public.create_profile_for_new_user() CASCADE;
DROP FUNCTION IF EXISTS public.create_email_preferences_for_new_user() CASCADE;

-- This will drop:
-- - create_profile_trigger
-- - create_email_preferences_trigger

-- Now create ONE unified function with correct schema
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
BEGIN
  -- Create profile with columns that exist in current profiles table
  INSERT INTO public.profiles (
    user_id,
    display_name,
    role,
    subscription_tier,
    created_at
  )
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'display_name', NULL),
    'user',
    'free',
    NOW()
  )
  ON CONFLICT (user_id) DO NOTHING;

  -- Create email preferences
  INSERT INTO public.user_email_preferences (
    user_id,
    created_at
  )
  VALUES (
    NEW.id,
    NOW()
  )
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    -- Log error but don't fail user creation
    RAISE WARNING 'Error in handle_new_user for user %: % (SQLSTATE: %)',
      NEW.id, SQLERRM, SQLSTATE;
    RETURN NEW;
END;
$$;

-- Create ONE trigger with a name that matches existing convention
CREATE TRIGGER on_auth_user_created_profile
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Grant necessary permissions
GRANT USAGE ON SCHEMA public TO postgres, authenticated, service_role, anon;
GRANT ALL ON public.profiles TO postgres, service_role;
GRANT ALL ON public.user_email_preferences TO postgres, service_role;

-- Ensure service role can bypass RLS for inserts
DROP POLICY IF EXISTS "Service role can insert profiles" ON profiles;
CREATE POLICY "Service role can insert profiles"
  ON profiles
  FOR INSERT
  TO service_role
  WITH CHECK (true);

DROP POLICY IF EXISTS "Service role can insert email preferences" ON user_email_preferences;
CREATE POLICY "Service role can insert email preferences"
  ON user_email_preferences
  FOR INSERT
  TO service_role
  WITH CHECK (true);

-- Add comment
COMMENT ON FUNCTION public.handle_new_user() IS
  'Unified trigger function that creates profile and email preferences for new users. Fixed to match current schema.';

-- Success message
DO $$
BEGIN
  RAISE NOTICE '';
  RAISE NOTICE '========================================';
  RAISE NOTICE 'MIGRATION 021 v2 COMPLETED!';
  RAISE NOTICE '========================================';
  RAISE NOTICE '';
  RAISE NOTICE '✓ Dropped old handle_new_user() function';
  RAISE NOTICE '✓ Dropped conflicting functions from migration 020';
  RAISE NOTICE '✓ Created new handle_new_user() with correct schema';
  RAISE NOTICE '✓ Created trigger: on_auth_user_created_profile';
  RAISE NOTICE '✓ Granted permissions and set up RLS';
  RAISE NOTICE '';
  RAISE NOTICE 'User signup should now work!';
END $$;
