# 🚨 EMERGENCY: Fix User Signup NOW

Your production database is missing the `profiles` table, preventing all user signups.

## Quick Fix (5 minutes)

### Step 1: Open Supabase Dashboard
1. Go to https://supabase.com/dashboard
2. Select your project
3. Click "SQL Editor" in the left sidebar

### Step 2: Apply Emergency Fix
1. Click "New Query"
2. Copy the **entire contents** of this file:
   ```
   supabase/migrations/020_emergency_fix_complete_schema.sql
   ```
3. Paste into the SQL Editor
4. Click "Run" (or press Cmd/Ctrl + Enter)

### Step 3: Verify Success
You should see output like:
```
========================================
EMERGENCY FIX COMPLETED SUCCESSFULLY!
========================================

Fixed issues:
1. ✓ Created profiles table
2. ✓ Set up profile creation trigger
3. ✓ Created email system tables
4. ✓ Set up email preferences trigger
5. ✓ Fixed existing users without profiles
6. ✓ Created all necessary indexes
7. ✓ Set up RLS policies

User signup should now work!
Test by creating a new account.
```

### Step 4: Test User Signup
1. Go to your app (localhost:3000 or production URL)
2. Try to sign up with a test email
3. You should receive a login email
4. Verify no more "profiles does not exist" errors

## What This Migration Does

This is a comprehensive emergency fix that:

1. **Creates the missing `profiles` table**
   - Stores user data (display_name, role, stripe info)
   - Links to auth.users

2. **Sets up automatic profile creation**
   - Trigger runs when new user signs up
   - Automatically creates profile row
   - Automatically creates email preferences row

3. **Creates all email system tables**
   - Email templates, campaigns, logs
   - User email preferences
   - Support ticket system
   - LLM-powered user interest profiles
   - Campaign execution tracking
   - Email queue for batch sending

4. **Fixes existing users**
   - Creates profiles for any users without them
   - Creates email preferences for existing users

5. **Sets up security**
   - Row Level Security (RLS) policies
   - Admin-only access to templates/campaigns
   - User access to own data

## Is This Safe?

✅ **YES** - This migration is 100% safe because:

- Uses `CREATE TABLE IF NOT EXISTS` - won't break if tables exist
- Uses `CREATE INDEX IF NOT EXISTS` - won't duplicate indexes
- Uses `DROP POLICY IF EXISTS` before creating - no conflicts
- Uses `ON CONFLICT DO NOTHING` - won't error on duplicates
- Uses `INSERT ... WHERE NOT EXISTS` - won't duplicate data
- Can be run multiple times without issues (idempotent)

## After Migration

Once the migration is applied:

1. **User signup will work immediately** ✓
2. **Existing users will have profiles** ✓
3. **Email system will be ready** ✓
4. **No code changes needed** ✓

## Next Steps (After Emergency Fix)

1. ✅ Test user signup works
2. ✅ Verify Resend domain (for email sending)
3. ✅ Set environment variables in Vercel:
   - `RESEND_API_KEY`
   - `CRON_SECRET`
   - `RESEND_FROM_EMAIL=noreply@paperswipe.com`
   - `RESEND_FROM_NAME=PaperSwipe`
4. ✅ Deploy to activate cron jobs
5. ✅ Run database test suite (optional verification)

## Troubleshooting

### If you get "relation already exists" errors:
**That's OK!** The migration handles this. As long as you see the success message at the end, it worked.

### If you still see "profiles does not exist":
1. Refresh your database connection
2. Try signing up again
3. Check Supabase logs for other errors

### If existing users can't log in:
Run this query separately:
```sql
INSERT INTO profiles (user_id, created_at)
SELECT id, created_at
FROM auth.users
WHERE NOT EXISTS (
  SELECT 1 FROM profiles WHERE profiles.user_id = auth.users.id
)
ON CONFLICT (user_id) DO NOTHING;
```

## Support

If you encounter any issues:
1. Check Supabase logs (Logs section in dashboard)
2. Verify the migration ran completely
3. Check for any error messages in the SQL Editor
4. Run the database test suite to verify setup

## Time Estimate

- Reading this guide: 2 minutes
- Applying migration: 1 minute
- Testing signup: 2 minutes
- **Total: 5 minutes**

---

**DO THIS NOW** to restore user signups! 🚀
