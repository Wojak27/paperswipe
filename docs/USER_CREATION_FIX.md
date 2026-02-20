# User Creation Fix Documentation

## Problem Summary

**Issue:** New users cannot be created in both development and production environments.

**Root Cause:** Missing database trigger to automatically create profile records when users sign up via OTP authentication.

## Technical Details

### What Was Happening

1. User enters email and receives OTP ✅
2. User verifies OTP successfully ✅
3. Supabase creates record in `auth.users` table ✅
4. **PROBLEM:** No profile record created in `profiles` table ❌
5. Cascading failures in other triggers:
   - `create_default_project()` fails (no profile exists)
   - `check_admin_email()` silently fails (tries to UPDATE non-existent profile)
6. User exists in auth but cannot use the application ❌

### Why It Broke

The database schema had these triggers:

```sql
-- Trigger 1: Create default "Bookmarks" project
CREATE TRIGGER on_auth_user_created_project
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION create_default_project();

-- Trigger 2: Check if user should be admin
CREATE TRIGGER on_auth_user_created_check_admin
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION check_admin_email();
```

**BUT** there was no trigger to create the profile first! The triggers assumed a profile existed, but nothing created it.

## The Solution

### Files Created/Modified

1. **`supabase/migrations/008_fix_profile_creation.sql`** (NEW)
   - Adds `handle_new_user()` function to create profiles
   - Creates trigger that fires BEFORE other triggers
   - Includes backfill for existing orphaned users

2. **`PRODUCTION_FIX.sql`** (UPDATED)
   - Complete production-ready fix script
   - Idempotent (safe to run multiple times)
   - Includes verification steps

### What The Fix Does

#### 1. Creates Profile Automatically

```sql
CREATE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO profiles (user_id, created_at, seed_categories, display_name, subscription_tier, role)
  VALUES (NEW.id, NOW(), '{}', ..., 'free', 'user')
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
```

#### 2. Adds Trigger (BEFORE INSERT)

```sql
CREATE TRIGGER on_auth_user_created_profile
  BEFORE INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();
```

**Key:** Uses `BEFORE INSERT` so the profile exists when other triggers run.

#### 3. Backfills Existing Users

```sql
INSERT INTO profiles (user_id, ...)
SELECT au.id, ...
FROM auth.users au
LEFT JOIN profiles p ON p.user_id = au.id
WHERE p.user_id IS NULL;
```

This fixes any orphaned users from before the fix was applied.

## Deployment Instructions

### For Development

1. **Apply the migration:**
   ```bash
   # If using Supabase CLI
   supabase db push

   # Or manually in Supabase Dashboard
   # Go to: SQL Editor → New query → Paste migration content → Run
   ```

2. **Verify it worked:**
   - Try creating a new user via the app
   - Check that a profile was created in the `profiles` table

### For Production

1. **Go to Supabase Dashboard → SQL Editor**

2. **Run `PRODUCTION_FIX.sql`:**
   - Copy the entire contents of `PRODUCTION_FIX.sql`
   - Paste into SQL Editor
   - Click "Run"

3. **Verify the output:**
   ```
   ✅ User creation fix applied successfully!
   Total users: X
   Total profiles: X (should match users)
   Orphaned users: 0 (should be 0)
   ```

4. **Test user creation:**
   - Go to your production app
   - Try signing up with a new email
   - Verify you can sign in and use the app

## Trigger Execution Order

After this fix, triggers fire in this order:

```
User signs up via OTP
    ↓
1. BEFORE INSERT: handle_new_user() → Creates profile ✅
    ↓
2. INSERT: New record added to auth.users
    ↓
3. AFTER INSERT: check_admin_email() → Updates profile if admin email
    ↓
4. AFTER INSERT: create_default_project() → Creates "Bookmarks" project
```

## Testing Checklist

### Development
- [ ] Run migration `008_fix_profile_creation.sql`
- [ ] Create new user via app
- [ ] Verify profile exists in database
- [ ] Verify default project was created
- [ ] Verify user can access the app

### Production
- [ ] Run `PRODUCTION_FIX.sql` in Supabase Dashboard
- [ ] Check output for verification counts
- [ ] Create test user via production app
- [ ] Verify profile exists
- [ ] Verify no errors in Supabase logs
- [ ] Delete test user (optional)

## Rollback Instructions

If you need to rollback (not recommended):

```sql
-- Remove the trigger
DROP TRIGGER IF EXISTS on_auth_user_created_profile ON auth.users;

-- Remove the function
DROP FUNCTION IF EXISTS handle_new_user();
```

**WARNING:** This will prevent new users from being created again!

## Common Issues

### Issue: "Profile already exists"
**Cause:** The trigger uses `ON CONFLICT DO NOTHING`, so duplicate inserts are ignored.
**Solution:** This is expected behavior and safe.

### Issue: "Admin role not being set"
**Cause:** Email not in `admin_emails` table.
**Solution:** Add your email:
```sql
INSERT INTO admin_emails (email) VALUES ('your-email@example.com');
```

### Issue: "Projects not being created"
**Cause:** The `create_default_project()` trigger might be missing.
**Solution:** Run step 5 from `PRODUCTION_FIX.sql` to recreate it.

## Related Files

- `supabase/migrations/001_initial_schema.sql` - Original profiles table definition
- `supabase/migrations/002_projects.sql` - Project creation trigger
- `supabase/migrations/003_admin_system.sql` - Admin check trigger
- `components/AuthGateModal.tsx` - Client-side auth UI
- `DEBUG_AUTH.md` - Authentication debugging guide

## Success Metrics

After applying this fix:

- ✅ New users can sign up successfully
- ✅ All new users have a profile in `profiles` table
- ✅ Default "Bookmarks" project is created automatically
- ✅ Admin users are promoted correctly if their email is whitelisted
- ✅ No orphaned `auth.users` records without profiles

## Questions?

If you encounter issues:

1. Check Supabase logs for error messages
2. Verify the trigger exists: `SELECT * FROM pg_trigger WHERE tgname = 'on_auth_user_created_profile';`
3. Check profile count: `SELECT COUNT(*) FROM profiles;`
4. Check user count: `SELECT COUNT(*) FROM auth.users;`
5. Find orphaned users:
   ```sql
   SELECT au.* FROM auth.users au
   LEFT JOIN profiles p ON p.user_id = au.id
   WHERE p.user_id IS NULL;
   ```
