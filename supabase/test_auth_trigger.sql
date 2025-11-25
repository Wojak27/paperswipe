-- Test if the auth trigger actually fires correctly
-- This simulates what happens during signup

DO $$
DECLARE
  test_user_id UUID := gen_random_uuid();
  test_email TEXT := 'test_' || gen_random_uuid()::text || '@example.com';
  profile_count INT;
  pref_count INT;
BEGIN
  RAISE NOTICE 'Testing auth trigger with user: %', test_email;

  -- Simulate auth.users insert (this should trigger our function)
  INSERT INTO auth.users (
    id,
    instance_id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    raw_app_meta_data,
    raw_user_meta_data,
    created_at,
    updated_at
  ) VALUES (
    test_user_id,
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    test_email,
    crypt('password', gen_salt('bf')),
    NOW(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{}'::jsonb,
    NOW(),
    NOW()
  );

  -- Wait a moment for trigger to fire
  PERFORM pg_sleep(0.5);

  -- Check if profile was created
  SELECT COUNT(*) INTO profile_count
  FROM profiles
  WHERE user_id = test_user_id;

  -- Check if email preferences were created
  SELECT COUNT(*) INTO pref_count
  FROM user_email_preferences
  WHERE user_id = test_user_id;

  IF profile_count = 0 THEN
    RAISE NOTICE '❌ FAILED: Profile was NOT created by trigger';
  ELSE
    RAISE NOTICE '✅ SUCCESS: Profile was created by trigger';
  END IF;

  IF pref_count = 0 THEN
    RAISE NOTICE '❌ FAILED: Email preferences were NOT created by trigger';
  ELSE
    RAISE NOTICE '✅ SUCCESS: Email preferences were created by trigger';
  END IF;

  -- Clean up test user
  DELETE FROM auth.users WHERE id = test_user_id;

  RAISE NOTICE '';
  RAISE NOTICE 'Test complete. Profile count: %, Pref count: %', profile_count, pref_count;

EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE '❌ ERROR during test: %', SQLERRM;
    RAISE NOTICE 'SQLSTATE: %', SQLSTATE;
    -- Try to clean up
    DELETE FROM auth.users WHERE id = test_user_id;
END $$;

-- Also check if triggers are actually attached
SELECT
  tgname as trigger_name,
  tgenabled as enabled,
  CASE tgenabled
    WHEN 'O' THEN '✅ Enabled'
    WHEN 'D' THEN '❌ Disabled'
    ELSE '⚠️ Unknown'
  END as status
FROM pg_trigger
WHERE tgname IN ('create_profile_trigger', 'create_email_preferences_trigger');
