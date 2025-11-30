-- Migration 022: Fix Infinite Recursion in Profiles RLS Policies
--
-- Problem: Admin policies on profiles table query the same table, creating infinite recursion.
-- The "Admins can view all profiles" and "Admins can update any profile" policies
-- do a SELECT on profiles to check if the user is admin, which triggers the same
-- SELECT policy again, creating infinite recursion.
--
-- Solution: Use a security definer function to bypass RLS when checking admin status.

-- Create a function that bypasses RLS to check if a user is admin
CREATE OR REPLACE FUNCTION public.is_admin(check_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM profiles
    WHERE user_id = check_user_id
    AND role = 'admin'
  );
$$;

COMMENT ON FUNCTION public.is_admin(UUID) IS
  'Checks if a user is an admin. Uses SECURITY DEFINER to bypass RLS and prevent infinite recursion.';

-- Now recreate the admin policies using this function
DROP POLICY IF EXISTS "Admins can view all profiles" ON profiles;
DROP POLICY IF EXISTS "Admins can update any profile" ON profiles;

CREATE POLICY "Admins can view all profiles"
  ON profiles FOR SELECT
  USING (
    -- Allow if user is admin (checked via security definer function)
    public.is_admin(auth.uid())
  );

CREATE POLICY "Admins can update any profile"
  ON profiles FOR UPDATE
  USING (
    -- Allow if user is admin (checked via security definer function)
    public.is_admin(auth.uid())
  );

-- Grant execute permission on the function
GRANT EXECUTE ON FUNCTION public.is_admin(UUID) TO authenticated, service_role;

-- Verify the policies are in place
DO $$
DECLARE
  policy_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO policy_count
  FROM pg_policies
  WHERE schemaname = 'public'
  AND tablename = 'profiles';

  RAISE NOTICE '';
  RAISE NOTICE '========================================';
  RAISE NOTICE 'MIGRATION 022 COMPLETED!';
  RAISE NOTICE '========================================';
  RAISE NOTICE '';
  RAISE NOTICE '✓ Created is_admin() security definer function';
  RAISE NOTICE '✓ Recreated admin policies without recursion';
  RAISE NOTICE '✓ Total policies on profiles table: %', policy_count;
  RAISE NOTICE '';
  RAISE NOTICE 'Infinite recursion in profiles RLS fixed!';
  RAISE NOTICE 'Stripe payment updates should now work.';
END $$;
