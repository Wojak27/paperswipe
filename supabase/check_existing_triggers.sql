-- Check what triggers and functions currently exist

-- Show all triggers on auth.users
SELECT
  'Triggers on auth.users:' as info;

SELECT
  tgname as trigger_name,
  tgenabled as enabled,
  CASE
    WHEN tgname LIKE 'RI_%' THEN '(System FK trigger)'
    WHEN tgname LIKE 'pg_%' THEN '(System trigger)'
    ELSE '(Custom trigger)'
  END as type
FROM pg_trigger
WHERE tgrelid = 'auth.users'::regclass
ORDER BY tgname;

-- Show all functions that might be user-creation related
SELECT
  'User creation functions:' as info;

SELECT
  n.nspname as schema,
  p.proname as function_name,
  pg_get_function_identity_arguments(p.oid) as arguments
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE p.proname ILIKE '%user%'
  OR p.proname ILIKE '%profile%'
  OR p.proname ILIKE '%handle%new%'
ORDER BY n.nspname, p.proname;
