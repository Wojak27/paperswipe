-- ============================================================================
-- MINIMAL FIX: Use Only Core Columns
-- This only uses columns that MUST exist from the first migration
-- Run this in Supabase Dashboard → SQL Editor
-- ============================================================================

-- Step 1: Drop everything and start fresh
DROP TRIGGER IF EXISTS on_auth_user_created_profile ON auth.users;
DROP TRIGGER IF EXISTS on_auth_user_created_project ON auth.users;
DROP TRIGGER IF EXISTS on_auth_user_created_check_admin ON auth.users;
DROP FUNCTION IF EXISTS handle_new_user() CASCADE;

-- Step 2: Create minimal handle_new_user function
-- Only uses columns that definitely exist from migration 001
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  -- Try minimal insert first
  INSERT INTO profiles (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Step 3: Create the trigger
CREATE TRIGGER on_auth_user_created_profile
  BEFORE INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION handle_new_user();

-- Step 4: Recreate the project trigger (if it exists)
CREATE OR REPLACE FUNCTION create_default_project()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO projects (user_id, name, is_default)
  VALUES (NEW.id, 'Bookmarks', TRUE)
  ON CONFLICT (user_id, name) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created_project
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION create_default_project();

-- Step 5: Recreate admin check trigger (if needed)
CREATE OR REPLACE FUNCTION check_admin_email()
RETURNS TRIGGER AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM admin_emails WHERE email = NEW.email) THEN
    UPDATE profiles SET role = 'admin' WHERE user_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created_check_admin
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION check_admin_email();

-- Step 6: Backfill
INSERT INTO profiles (user_id)
SELECT au.id
FROM auth.users au
LEFT JOIN profiles p ON p.user_id = au.id
WHERE p.user_id IS NULL
ON CONFLICT (user_id) DO NOTHING;

-- Step 7: Verify
SELECT
  'Minimal fix applied!' as status,
  COUNT(*) as orphaned_users
FROM auth.users au
LEFT JOIN profiles p ON p.user_id = au.id
WHERE p.user_id IS NULL;
