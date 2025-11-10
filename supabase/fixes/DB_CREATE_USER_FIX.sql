-- ============================================================================
-- FIX: Make triggers fail-safe so they don't break user creation
-- ============================================================================

-- Fix 1: Make handle_new_user more robust
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO profiles (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;
  
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- Log error but don't break user creation
  RAISE WARNING 'Error in handle_new_user: %', SQLERRM;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Fix 2: Make create_default_project fail-safe
CREATE OR REPLACE FUNCTION create_default_project()
RETURNS TRIGGER AS $$
BEGIN
  -- Only create project if profiles table has the user
  IF EXISTS (SELECT 1 FROM profiles WHERE user_id = NEW.id) THEN
    INSERT INTO projects (user_id, name, is_default)
    VALUES (NEW.id, 'Bookmarks', TRUE)
    ON CONFLICT (user_id, name) DO NOTHING;
  END IF;
  
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- Log error but don't break user creation
  RAISE WARNING 'Error in create_default_project: %', SQLERRM;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Fix 3: Make check_admin_email fail-safe
CREATE OR REPLACE FUNCTION check_admin_email()
RETURNS TRIGGER AS $$
BEGIN
  -- Only update if profiles table has the user
  IF EXISTS (SELECT 1 FROM profiles WHERE user_id = NEW.id) THEN
    IF EXISTS (SELECT 1 FROM admin_emails WHERE email = NEW.email) THEN
      UPDATE profiles SET role = 'admin' WHERE user_id = NEW.id;
    END IF;
  END IF;
  
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- Log error but don't break user creation
  RAISE WARNING 'Error in check_admin_email: %', SQLERRM;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Recreate triggers in correct order
DROP TRIGGER IF EXISTS on_auth_user_created_profile ON auth.users;
DROP TRIGGER IF EXISTS on_auth_user_created_project ON auth.users;
DROP TRIGGER IF EXISTS on_auth_user_created_check_admin ON auth.users;

CREATE TRIGGER on_auth_user_created_profile
  BEFORE INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION handle_new_user();

CREATE TRIGGER on_auth_user_created_project
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION create_default_project();

CREATE TRIGGER on_auth_user_created_check_admin
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION check_admin_email();

-- Backfill missing profiles
INSERT INTO profiles (user_id)
SELECT au.id
FROM auth.users au
LEFT JOIN profiles p ON p.user_id = au.id
WHERE p.user_id IS NULL
ON CONFLICT (user_id) DO NOTHING;

-- Success!
SELECT 
  '✅ Fixed! All triggers now fail-safe.' as status,
  'Try creating a new user now!' as message;