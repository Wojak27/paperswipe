-- =====================================================
-- STRIPE INTEGRATION MIGRATION
-- Run this in your Supabase SQL Editor
-- =====================================================

-- Step 1: Check if columns already exist
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name = 'profiles'
AND column_name IN ('stripe_customer_id', 'stripe_subscription_id', 'subscription_status');

-- If the above query returns 0 rows, the columns don't exist yet
-- Proceed to Step 2

-- Step 2: Add Stripe columns to profiles table
ALTER TABLE profiles
ADD COLUMN IF NOT EXISTS stripe_customer_id TEXT,
ADD COLUMN IF NOT EXISTS stripe_subscription_id TEXT,
ADD COLUMN IF NOT EXISTS subscription_status TEXT;

-- Step 3: Create index for faster lookups
CREATE INDEX IF NOT EXISTS idx_profiles_stripe_customer_id
ON profiles(stripe_customer_id)
WHERE stripe_customer_id IS NOT NULL;

-- Step 4: Add helpful comments
COMMENT ON COLUMN profiles.stripe_customer_id IS 'Stripe customer ID for billing';
COMMENT ON COLUMN profiles.stripe_subscription_id IS 'Stripe subscription ID for Pro plan';
COMMENT ON COLUMN profiles.subscription_status IS 'Stripe subscription status (active, canceled, past_due, etc.)';

-- Step 5: Verify columns were created successfully
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_name = 'profiles'
AND column_name IN ('stripe_customer_id', 'stripe_subscription_id', 'subscription_status')
ORDER BY column_name;

-- You should see 3 rows returned with the column details

-- CRITICAL FIX for production: Enable user registration by creating profiles automatically
-- Run this in Supabase Dashboard → SQL Editor
-- This script is idempotent and safe to run multiple times
--
-- PROBLEM: New users cannot be created because no profile is created when they sign up
-- SOLUTION: Add trigger to automatically create profile records for new users

-- ============================================================================
-- STEP 1: Create function to handle new user profile creation
-- ============================================================================
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  -- Insert a new profile for the user with default values
  INSERT INTO profiles (user_id, created_at, seed_categories, display_name, subscription_tier, role)
  VALUES (
    NEW.id,
    NOW(),
    '{}',  -- Empty array for seed_categories
    NEW.raw_user_meta_data->>'display_name',  -- Extract display name from metadata if available
    'free',  -- Default subscription tier
    'user'   -- Default role (will be overridden by check_admin_email if applicable)
  )
  ON CONFLICT (user_id) DO NOTHING;  -- Prevent duplicate inserts

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- STEP 2: Create trigger to automatically create profiles
-- ============================================================================
-- This trigger fires BEFORE other triggers to ensure the profile exists
DROP TRIGGER IF EXISTS on_auth_user_created_profile ON auth.users;

CREATE TRIGGER on_auth_user_created_profile
  BEFORE INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION handle_new_user();

-- ============================================================================
-- STEP 3: Backfill profiles for existing users without them
-- ============================================================================
-- This fixes any orphaned auth.users records from before this fix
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

-- ============================================================================
-- STEP 4: Fix admin email check trigger
-- ============================================================================
-- Ensure admin_emails table exists
CREATE TABLE IF NOT EXISTS admin_emails (
  email TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID REFERENCES auth.users(id)
);

-- Enable RLS on admin_emails
ALTER TABLE admin_emails ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist to recreate them
DROP POLICY IF EXISTS "Admins can view admin emails" ON admin_emails;
DROP POLICY IF EXISTS "Admins can insert admin emails" ON admin_emails;
DROP POLICY IF EXISTS "Admins can delete admin emails" ON admin_emails;

-- Only admins can view admin_emails
CREATE POLICY "Admins can view admin emails"
  ON admin_emails FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.user_id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

-- Only admins can insert admin_emails
CREATE POLICY "Admins can insert admin emails"
  ON admin_emails FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.user_id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

-- Only admins can delete admin_emails
CREATE POLICY "Admins can delete admin emails"
  ON admin_emails FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.user_id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

-- Function to auto-promote users with admin emails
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

-- Recreate the admin check trigger to run AFTER profile creation
DROP TRIGGER IF EXISTS on_auth_user_created_check_admin ON auth.users;
CREATE TRIGGER on_auth_user_created_check_admin
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION check_admin_email();

-- ============================================================================
-- STEP 5: Verify default project creation is still working
-- ============================================================================
-- The create_default_project trigger should already exist from migration 002
-- It runs AFTER INSERT, so it will execute after handle_new_user() creates the profile
-- Just verify it exists:
CREATE OR REPLACE FUNCTION create_default_project()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO projects (user_id, name, is_default)
  VALUES (NEW.id, 'Bookmarks', TRUE)
  ON CONFLICT (user_id, name) DO NOTHING;  -- Prevent duplicate projects
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created_project ON auth.users;
CREATE TRIGGER on_auth_user_created_project
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION create_default_project();

-- ============================================================================
-- STEP 6: Optional - Add your admin email
-- ============================================================================
-- Uncomment and replace with your actual admin email:
-- INSERT INTO admin_emails (email) VALUES ('your-admin@example.com')
-- ON CONFLICT (email) DO NOTHING;

-- ============================================================================
-- STEP 7: Verify the fix
-- ============================================================================
DO $$
DECLARE
  orphaned_count INTEGER;
  total_users INTEGER;
  total_profiles INTEGER;
BEGIN
  -- Count users without profiles (should be 0 after backfill)
  SELECT COUNT(*) INTO orphaned_count
  FROM auth.users au
  LEFT JOIN profiles p ON p.user_id = au.id
  WHERE p.user_id IS NULL;

  -- Count total users and profiles
  SELECT COUNT(*) INTO total_users FROM auth.users;
  SELECT COUNT(*) INTO total_profiles FROM profiles;

  RAISE NOTICE '========================================';
  RAISE NOTICE 'PRODUCTION FIX COMPLETED SUCCESSFULLY';
  RAISE NOTICE '========================================';
  RAISE NOTICE 'Total users: %', total_users;
  RAISE NOTICE 'Total profiles: %', total_profiles;
  RAISE NOTICE 'Orphaned users (should be 0): %', orphaned_count;
  RAISE NOTICE '';
  RAISE NOTICE 'New users can now be created!';
  RAISE NOTICE 'Profiles will be created automatically.';
  RAISE NOTICE '========================================';
END $$;

-- Success message
SELECT
  '✅ User creation fix applied successfully!' AS status,
  'New users will now have profiles created automatically' AS message;


