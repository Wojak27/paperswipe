# Database Migrations Applied

This document tracks all database migrations applied to fix user signup and implement the email campaign system.

## Critical Fix: User Signup (Migrations 020-024)

### Migration 020: Emergency Schema Fix
**File**: `supabase/migrations/020_emergency_fix_complete_schema.sql`
**Applied**: During signup failure debugging
**Purpose**: Created all missing tables that were causing "relation does not exist" errors

**Tables Created**:
- `profiles` - User profile information with billing fields
- `user_email_preferences` - Email subscription preferences
- `user_interest_profiles` - LLM-generated user interest analysis
- `email_templates` - Reusable email templates
- `email_campaigns` - Campaign definitions
- `email_logs` - Email delivery tracking
- `email_queue` - Pending emails awaiting delivery
- `campaign_executions` - Campaign execution history
- `support_tickets` - Customer support system

### Migration 021: Initial Trigger Fix (Failed)
**File**: `supabase/migrations/021_fix_conflicting_triggers.sql`
**Applied**: First attempt to fix triggers
**Status**: ❌ Did not resolve the issue
**Why Failed**: Created admin_emails table but didn't remove broken triggers

### Migration 022: Admin Emails Table
**File**: `supabase/migrations/022_create_admin_emails_and_final_fix.sql`
**Applied**: Created missing admin_emails table
**Status**: ⚠️ Partially successful
**Result**: Fixed "admin_emails does not exist" error but revealed "projects" error

### Migration 023: Final Complete Fix (Failed)
**File**: `supabase/migrations/023_final_complete_fix.sql`
**Applied**: Attempted to disable broken triggers
**Status**: ❌ Failed due to permissions
**Why Failed**:
- PostgreSQL doesn't support `DISABLE TRIGGER IF EXISTS` syntax
- Lacked permissions to alter triggers on `auth.users` table
- All three triggers remained enabled

### Migration 024: Drop Broken Trigger Functions ✅ SUCCESS
**File**: `supabase/migrations/024_drop_broken_trigger_functions.sql`
**Applied**: Final successful fix
**Status**: ✅ **THIS FIXED USER SIGNUP**

**What It Did**:
```sql
DROP FUNCTION IF EXISTS public.check_admin_email() CASCADE;
DROP FUNCTION IF EXISTS public.create_default_project() CASCADE;
DROP FUNCTION IF EXISTS public.initialize_user_project() CASCADE;
```

**Result**:
- Removed broken `on_auth_user_created_check_admin` trigger
- Removed broken `on_auth_user_created_project` trigger
- Left working `on_auth_user_created_profile` trigger intact
- User signup now works perfectly

## Current Database State

### Active Triggers on auth.users
Only one trigger remains active (verified via migration 024):
- ✅ `on_auth_user_created_profile` - ENABLED
  - Fires the `handle_new_user()` function
  - Auto-creates profile record in `profiles` table
  - Auto-creates preferences in `user_email_preferences` table

### Removed/Disabled Triggers
- ❌ `on_auth_user_created_check_admin` - REMOVED (was checking non-existent admin_emails)
- ❌ `on_auth_user_created_project` - REMOVED (was creating projects with wrong schema)

## Testing & Verification

### Test Script
**File**: `scripts/test-user-signup.ts`
**Purpose**: Validates complete signup flow end-to-end
**Usage**: `npx tsx scripts/test-user-signup.ts`

**What It Tests**:
1. User creation via Supabase Auth Admin API
2. Profile auto-creation via database trigger
3. Email preferences auto-creation via database trigger
4. Correct default values (role=user, tier=free)
5. Cleanup of test data

**Test Results** (as of last run):
```
✅ User created with ID: [uuid]
✅ Profile created successfully
✅ Email preferences created successfully
✅ ALL TESTS PASSED!
✅ Test user deleted
```

### Integration Tests
**File**: `tests/integration/user-signup.test.ts`
**Framework**: Jest
**Usage**: `pnpm test tests/integration/user-signup.test.ts`

**Test Coverage**:
- User creation with profile and preferences
- Admin role assignment for whitelisted emails
- Duplicate signup handling
- Single profile per user constraint
- Complete table creation during signup
- Schema validation for all tables

## Email Campaign System

### Tables Created (Migration 020)

#### user_interest_profiles
Stores LLM-generated analysis of user interests
```sql
- user_id (PK)
- interests (JSONB) - Categories, keywords, topics
- research_areas (TEXT[])
- skill_level (VARCHAR)
- preferred_paper_types (TEXT[])
- analysis_metadata (JSONB) - LLM model, timestamp
```

#### email_campaigns
Campaign definitions
```sql
- id (PK)
- name, description
- campaign_type (weekly_recommendations, newsletter, etc.)
- schedule_config (JSONB) - Cron expression, timezone
- is_active (BOOLEAN)
```

#### email_queue
Pending emails awaiting delivery
```sql
- id (PK)
- campaign_execution_id (FK)
- user_id (FK)
- recipient_email
- subject, html_content, text_content
- status (pending, sent, failed)
- resend_id - Tracking ID from Resend API
```

#### email_logs
Historical record of all sent emails
```sql
- id (PK)
- user_id (FK)
- campaign_execution_id (FK)
- recipient_email, subject
- status (delivered, bounced, opened, clicked)
- metadata (JSONB) - Resend response, error details
```

#### campaign_executions
Tracks each campaign run
```sql
- id (PK)
- campaign_id (FK)
- status (running, completed, failed)
- emails_sent, emails_failed
- started_at, completed_at
- error_message
```

## Email System Architecture

### Components Built

1. **LLM Integration** ([lib/llm/openrouter.ts](lib/llm/openrouter.ts))
   - OpenRouter client with Claude 3.5 Sonnet
   - User behavior analysis
   - Paper relevance scoring

2. **User Analyzer** ([lib/email-campaigns/user-analyzer.ts](lib/email-campaigns/user-analyzer.ts))
   - Fetches user's paper interactions
   - Generates interest profiles via LLM
   - Caches profiles in `user_interest_profiles` table

3. **Recommendation Engine** ([lib/email-campaigns/recommendation-engine.ts](lib/email-campaigns/recommendation-engine.ts))
   - LLM-powered paper recommendations
   - Relevance scoring (1-10)
   - Personalized explanations

4. **Email Templates** ([lib/email-campaigns/email-templates.ts](lib/email-campaigns/email-templates.ts))
   - Beautiful HTML email generation
   - Weekly recommendations format
   - Newsletter format
   - Unsubscribe handling

5. **Resend Client** ([lib/email-campaigns/resend-client.ts](lib/email-campaigns/resend-client.ts))
   - Resend API integration
   - Email sending with retry logic
   - Delivery tracking

6. **Campaign Sender** ([lib/email-campaigns/campaign-sender.ts](lib/email-campaigns/campaign-sender.ts))
   - Orchestrates complete campaign execution
   - Batch processing (10 users at a time)
   - Queue management
   - Rate limiting

7. **Cron Endpoint** ([app/api/cron/campaigns/route.ts](app/api/cron/campaigns/route.ts))
   - Vercel cron job endpoint
   - Executes campaigns on schedule
   - Protected by CRON_SECRET

### Campaign Schedule
- **Weekly Recommendations**: Mondays at 9:00 AM UTC
- **Newsletter**: Wednesdays at 10:00 AM UTC

## Current Status

### ✅ Working
- User signup (profiles and email preferences auto-created)
- Database triggers functioning correctly
- Test scripts validate complete flow
- Email campaign system fully built

### ⚠️ Pending Action Required
- **Resend Domain Verification** - Domain `paperswipe.co` must be verified
  - Go to: https://resend.com/domains
  - Add DNS records: DKIM, SPF, DMARC
  - Verify domain
  - Current error: `450 The paperswipe.co domain is not verified`

### 📋 Deployment Checklist
Once domain is verified:
1. Set environment variables in Vercel:
   - `RESEND_API_KEY` (already set)
   - `CRON_SECRET` (generate random string)
   - `OPENROUTER_API_KEY` (already set)
2. Deploy to production
3. Configure Vercel cron jobs (already in `vercel.json`)
4. Test campaign execution manually via API call
5. Monitor first automated campaign run

## Troubleshooting

### If User Signup Fails Again
1. Check trigger status:
   ```sql
   SELECT tgname, tgenabled
   FROM pg_trigger
   WHERE tgrelid = 'auth.users'::regclass
   AND tgname NOT LIKE 'RI_%';
   ```
   Should show only `on_auth_user_created_profile` as enabled.

2. Run test script:
   ```bash
   npx tsx scripts/test-user-signup.ts
   ```

3. Check Supabase logs in dashboard

### If Emails Don't Send
1. Verify domain in Resend dashboard
2. Check DNS records are correct
3. Test email sending via Resend API directly
4. Check `email_queue` table for failed emails
5. Review `email_logs` for error messages

## Migration Order

If recreating database from scratch:
1. `020_emergency_fix_complete_schema.sql` - Creates all tables
2. `024_drop_broken_trigger_functions.sql` - Ensures only working trigger remains

**Note**: Migrations 021, 022, and 023 were intermediate attempts and are NOT needed if starting fresh.
