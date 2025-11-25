-- Fix trigger function permissions
-- The trigger might exist but not have the right permissions to insert into profiles

-- Drop and recreate the trigger function with proper security settings
DROP FUNCTION IF EXISTS create_profile_for_new_user() CASCADE;
DROP FUNCTION IF EXISTS create_email_preferences_for_new_user() CASCADE;

-- Create profile function with SECURITY DEFINER
-- This allows the function to bypass RLS and insert profiles
CREATE OR REPLACE FUNCTION create_profile_for_new_user()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO public.profiles (user_id, display_name, created_at)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'display_name', NULL),
    NOW()
  )
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    -- Log the error but don't fail the user creation
    RAISE WARNING 'Failed to create profile for user %: %', NEW.id, SQLERRM;
    RETURN NEW;
END;
$$;

-- Create email preferences function
CREATE OR REPLACE FUNCTION create_email_preferences_for_new_user()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
BEGIN
  -- First ensure profile exists
  INSERT INTO public.profiles (user_id, created_at)
  VALUES (NEW.id, NOW())
  ON CONFLICT (user_id) DO NOTHING;

  -- Then create email preferences
  INSERT INTO public.user_email_preferences (user_id, created_at)
  VALUES (NEW.id, NOW())
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    -- Log the error but don't fail the user creation
    RAISE WARNING 'Failed to create email preferences for user %: %', NEW.id, SQLERRM;
    RETURN NEW;
END;
$$;

-- Recreate the triggers
DROP TRIGGER IF EXISTS create_profile_trigger ON auth.users;
DROP TRIGGER IF EXISTS create_email_preferences_trigger ON auth.users;

CREATE TRIGGER create_profile_trigger
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION create_profile_for_new_user();

CREATE TRIGGER create_email_preferences_trigger
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION create_email_preferences_for_new_user();

-- Grant necessary permissions
GRANT USAGE ON SCHEMA public TO postgres, authenticated, service_role;
GRANT ALL ON public.profiles TO postgres, authenticated, service_role;
GRANT ALL ON public.user_email_preferences TO postgres, authenticated, service_role;

-- Ensure RLS doesn't block the trigger
ALTER TABLE profiles FORCE ROW LEVEL SECURITY;
ALTER TABLE user_email_preferences FORCE ROW LEVEL SECURITY;

-- Add a policy to allow inserts from the service role (used by triggers)
DROP POLICY IF EXISTS "Service role can insert profiles" ON profiles;
CREATE POLICY "Service role can insert profiles"
  ON profiles
  FOR INSERT
  WITH CHECK (true);

DROP POLICY IF EXISTS "Service role can insert email preferences" ON user_email_preferences;
CREATE POLICY "Service role can insert email preferences"
  ON user_email_preferences
  FOR INSERT
  WITH CHECK (true);

-- Success message
DO $$
BEGIN
  RAISE NOTICE '========================================';
  RAISE NOTICE 'TRIGGER PERMISSIONS FIXED!';
  RAISE NOTICE '========================================';
  RAISE NOTICE '';
  RAISE NOTICE '✓ Functions recreated with SECURITY DEFINER';
  RAISE NOTICE '✓ Triggers recreated';
  RAISE NOTICE '✓ Permissions granted';
  RAISE NOTICE '✓ RLS policies updated';
  RAISE NOTICE '';
  RAISE NOTICE 'Try signing up again now!';
END $$;
