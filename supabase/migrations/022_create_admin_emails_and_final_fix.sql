-- Migration 022: Create missing admin_emails table and finalize user creation

-- Create admin_emails table (used by check_admin_email function)
CREATE TABLE IF NOT EXISTS public.admin_emails (
  email VARCHAR(255) PRIMARY KEY,
  added_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  added_by UUID REFERENCES auth.users(id),
  notes TEXT
);

-- Enable RLS
ALTER TABLE admin_emails ENABLE ROW LEVEL SECURITY;

-- Only admins can view/manage admin emails
DROP POLICY IF EXISTS "Admins can view admin emails" ON admin_emails;
CREATE POLICY "Admins can view admin emails"
  ON admin_emails FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.user_id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "Admins can manage admin emails" ON admin_emails;
CREATE POLICY "Admins can manage admin emails"
  ON admin_emails FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.user_id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

-- Create the check_admin_email function if it doesn't exist
CREATE OR REPLACE FUNCTION public.check_admin_email()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
BEGIN
  -- Check if user's email is in admin_emails table
  IF EXISTS (
    SELECT 1 FROM admin_emails
    WHERE email = NEW.email
  ) THEN
    -- Update profile to admin role
    UPDATE profiles
    SET role = 'admin'
    WHERE user_id = NEW.id;
  END IF;

  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    -- Don't fail user creation if admin check fails
    RAISE WARNING 'Error in check_admin_email for user %: %', NEW.id, SQLERRM;
    RETURN NEW;
END;
$$;

-- Recreate the trigger if needed
DROP TRIGGER IF EXISTS on_auth_user_created_check_admin ON auth.users;
CREATE TRIGGER on_auth_user_created_check_admin
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.check_admin_email();

-- Add some default admin emails (optional - uncomment and add your admin emails)
-- INSERT INTO admin_emails (email, notes) VALUES
--   ('your-email@example.com', 'Primary admin')
-- ON CONFLICT (email) DO NOTHING;

COMMENT ON TABLE admin_emails IS 'List of email addresses that should be granted admin role on signup';
COMMENT ON FUNCTION check_admin_email() IS 'Automatically grants admin role to users whose email is in admin_emails table';

-- Success
DO $$
BEGIN
  RAISE NOTICE '';
  RAISE NOTICE '========================================';
  RAISE NOTICE 'MIGRATION 022 COMPLETED!';
  RAISE NOTICE '========================================';
  RAISE NOTICE '';
  RAISE NOTICE '✓ Created admin_emails table';
  RAISE NOTICE '✓ Created check_admin_email function';
  RAISE NOTICE '✓ Set up RLS policies';
  RAISE NOTICE '✓ Created trigger for admin checking';
  RAISE NOTICE '';
  RAISE NOTICE 'User signup should now work completely!';
END $$;
