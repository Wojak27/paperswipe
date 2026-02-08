-- Migration: Fix Profile Creation for New Users
-- This migration ensures that a profile is automatically created when a new user signs up
-- CRITICAL: This must run BEFORE the existing project creation and admin check triggers

-- Step 0: Ensure required columns exist on profiles table
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS role VARCHAR(50) DEFAULT 'user';

-- Ensure admin_emails table exists (needed for check_admin_email function)
CREATE TABLE IF NOT EXISTS admin_emails (
  email TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Step 1: Create the function to handle new user profile creation
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  -- Insert a new profile for the user with default values
  INSERT INTO profiles (user_id, created_at, seed_categories, display_name, subscription_tier, role)
  VALUES (
    NEW.id,
    now(),
    '{}',  -- Empty array for seed_categories
    NEW.raw_user_meta_data->>'display_name',  -- Extract display name from metadata if available
    'free',  -- Default subscription tier
    'user'   -- Default role (will be overridden by check_admin_email if applicable)
  )
  ON CONFLICT (user_id) DO NOTHING;  -- Prevent duplicate inserts

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Step 2: Drop the trigger if it already exists (for idempotency)
DROP TRIGGER IF EXISTS on_auth_user_created_profile ON auth.users;

-- Step 3: Create the trigger to fire when a new user is created
-- IMPORTANT: This uses BEFORE INSERT to ensure the profile exists BEFORE other triggers run
CREATE TRIGGER on_auth_user_created_profile
  BEFORE INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION handle_new_user();

-- Step 4: Backfill profiles for any existing users that don't have one
-- This fixes any orphaned auth.users records from before this migration
INSERT INTO profiles (user_id, created_at, seed_categories, display_name, subscription_tier, role)
SELECT
  au.id,
  au.created_at,
  '{}',
  au.raw_user_meta_data->>'display_name',
  'free',
  'user'
FROM auth.users au
LEFT JOIN profiles p ON p.user_id = au.id
WHERE p.user_id IS NULL  -- Only insert for users without profiles
ON CONFLICT (user_id) DO NOTHING;

-- Step 5: Fix the check_admin_email trigger to handle the new timing
-- Since our new trigger runs BEFORE INSERT, we need to update the admin check to run AFTER
-- and handle the case where the profile already exists
DROP TRIGGER IF EXISTS on_auth_user_created_check_admin ON auth.users;

CREATE OR REPLACE FUNCTION check_admin_email()
RETURNS TRIGGER AS $$
BEGIN
  -- Check if the user's email is in admin_emails
  IF EXISTS (SELECT 1 FROM admin_emails WHERE email = NEW.email) THEN
    -- Update the profile that was just created by handle_new_user()
    UPDATE profiles SET role = 'admin' WHERE user_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Recreate the admin check trigger to run AFTER (after handle_new_user has created the profile)
CREATE TRIGGER on_auth_user_created_check_admin
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION check_admin_email();

-- Step 6: Verify the create_default_project trigger order
-- It should run AFTER the profile is created, which it will since it's also AFTER INSERT
-- No changes needed, but let's add a comment for clarity
COMMENT ON FUNCTION create_default_project() IS
  'Creates a default "Bookmarks" project for new users. Depends on handle_new_user() creating the profile first.';

-- Step 7: Create an index on profiles.user_id for better join performance
-- (This should already exist as it''s the primary key, but adding explicitly for safety)
CREATE INDEX IF NOT EXISTS idx_profiles_user_id ON profiles(user_id);

-- Step 8: Log successful migration
DO $$
BEGIN
  RAISE NOTICE 'Migration 008_fix_profile_creation completed successfully';
  RAISE NOTICE 'Profile creation trigger installed';
  RAISE NOTICE 'Backfilled % profiles for existing users', (
    SELECT COUNT(*) FROM auth.users au
    WHERE NOT EXISTS (SELECT 1 FROM profiles p WHERE p.user_id = au.id)
  );
END $$;
