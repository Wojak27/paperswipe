# Email Campaign System - Deployment Checklist

This checklist ensures the email campaign system is properly deployed to production.

## Prerequisites

- [ ] Resend account created and API key obtained
- [ ] Domain verified in Resend (paperswipe.com)
- [ ] DNS records configured (DKIM, SPF, DMARC)
- [ ] `RESEND_API_KEY` added to environment variables
- [ ] `RESEND_FROM_EMAIL` set (e.g., noreply@paperswipe.com)
- [ ] `RESEND_FROM_NAME` set (e.g., PaperSwipe)
- [ ] `CRON_SECRET` generated for Vercel cron jobs
- [ ] `OPENROUTER_API_KEY` available for LLM features

## Database Migrations

Apply these migrations in order via Supabase SQL Editor:

### Step 1: Apply Core Schema Migration
```sql
-- File: supabase/migrations/019_ensure_core_schema.sql
```
**What it does:**
- Ensures `profiles` table exists with role field
- Creates triggers for auto-creating profiles on user signup
- Sets up RLS policies for profiles

**Verification:**
```sql
SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename = 'profiles';
SELECT * FROM pg_trigger WHERE tgname = 'create_profile_trigger';
```

### Step 2: Apply Email System Migration
```sql
-- File: supabase/migrations/016_email_system.sql
```
**What it does:**
- Creates `email_templates`, `email_campaigns`, `email_logs` tables
- Creates `user_email_preferences`, `support_tickets` tables
- Sets up RLS policies
- Creates triggers for analytics

**Verification:**
```sql
SELECT tablename FROM pg_tables WHERE schemaname = 'public'
AND tablename IN ('email_templates', 'email_campaigns', 'email_logs', 'user_email_preferences', 'support_tickets');
```

### Step 3: Apply User Interest Profiles Migration
```sql
-- File: supabase/migrations/017_user_interest_profiles.sql
```
**What it does:**
- Creates `user_interest_profiles` table for LLM-generated profiles
- Creates `campaign_executions` table for tracking campaign runs
- Creates `email_queue` table for batch email processing

**Verification:**
```sql
SELECT tablename FROM pg_tables WHERE schemaname = 'public'
AND tablename IN ('user_interest_profiles', 'campaign_executions', 'email_queue');
```

### Step 4: Run Complete Test Suite
```sql
-- File: tests/database/email-system.test.sql
```

**Expected Output:**
```
✓ Test 1 PASSED: All required tables exist
✓ Test 2 PASSED: All required indexes exist
✓ Test 3 PASSED: Triggers and functions exist
✓ Test 4 PASSED: All RLS policies exist
✓ Test 5 PASSED: All foreign key constraints exist
✓ Test 6 PASSED: Email campaign workflow works correctly
=================================
EMAIL SYSTEM TEST SUITE COMPLETE
=================================
```

## Application Code Tests

### Run Unit Tests
```bash
# Install dependencies if needed
pnpm install

# Run email template tests
pnpm test tests/unit/email-templates.test.ts

# Run Resend client tests
pnpm test tests/unit/resend-client.test.ts
```

**Expected Results:**
- All email template tests pass (HTML generation, escaping, validation)
- All Resend client tests pass (sending, batching, error handling)

## Environment Variables

Verify all required environment variables are set in Vercel:

```bash
# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJ...

# Resend
RESEND_API_KEY=re_...
RESEND_FROM_EMAIL=noreply@paperswipe.com
RESEND_FROM_NAME=PaperSwipe

# OpenRouter for LLM
OPENROUTER_API_KEY=sk-or-...

# Cron Security
CRON_SECRET=<generate-random-secret>

# App URL
NEXT_PUBLIC_APP_URL=https://paperswipe.com
```

## Verify Resend Domain

```bash
# Test sending a single email via API
curl -X POST https://paperswipe.com/api/test-email \
  -H "Content-Type: application/json" \
  -d '{"to":"your@email.com"}'
```

## Deploy to Vercel

1. Commit all changes:
```bash
git add .
git commit -m "Add email campaign system with LLM personalization"
git push origin main
```

2. Vercel will automatically deploy

3. Verify cron jobs are scheduled:
   - Go to Vercel Dashboard → Project → Settings → Cron Jobs
   - Should see:
     - `/api/cron/campaigns?type=weekly_recommendations` (Mondays 9 AM)
     - `/api/cron/campaigns?type=weekly_digest` (Wednesdays 10 AM)

## Post-Deployment Verification

### 1. Test User Signup Flow
```bash
# Create a test account
# Verify:
- Profile is auto-created in `profiles` table
- Email preferences are auto-created in `user_email_preferences` table
```

### 2. Test Manual Campaign Trigger
```bash
curl -X POST https://paperswipe.com/api/cron/campaigns?type=weekly_recommendations \
  -H "Authorization: Bearer <CRON_SECRET>"
```

**Expected:**
- Campaign execution record created in `campaign_executions`
- Emails queued in `email_queue`
- Emails sent successfully
- Check `email_logs` for delivery status

### 3. Monitor First Cron Execution
- Wait for Monday 9 AM UTC (or trigger manually)
- Check Vercel logs for execution
- Verify emails are sent to subscribed users
- Check Resend dashboard for delivery stats

### 4. Check LLM Cost Tracking
```sql
SELECT
  ce.id,
  ec.name as campaign_name,
  ce.users_targeted,
  ce.emails_sent,
  ce.llm_calls,
  ce.llm_tokens_used,
  ce.llm_cost_usd,
  ce.started_at,
  ce.completed_at,
  ce.status
FROM campaign_executions ce
JOIN email_campaigns ec ON ce.campaign_id = ec.id
ORDER BY ce.started_at DESC
LIMIT 10;
```

## Rollback Plan

If something goes wrong:

1. **Disable Cron Jobs:**
   - Remove cron entries from `vercel.json`
   - Redeploy

2. **Stop Running Campaigns:**
```sql
UPDATE campaign_executions
SET status = 'cancelled'
WHERE status = 'running';
```

3. **Clear Email Queue:**
```sql
DELETE FROM email_queue
WHERE status = 'pending';
```

## Monitoring

### Key Metrics to Track

1. **Campaign Success Rate:**
```sql
SELECT
  DATE(started_at) as date,
  COUNT(*) as total_campaigns,
  SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as successful,
  ROUND(AVG(emails_sent::numeric / NULLIF(emails_queued, 0) * 100), 2) as delivery_rate
FROM campaign_executions
WHERE started_at > NOW() - INTERVAL '30 days'
GROUP BY DATE(started_at)
ORDER BY date DESC;
```

2. **LLM Cost Tracking:**
```sql
SELECT
  DATE(started_at) as date,
  SUM(llm_cost_usd) as total_cost,
  SUM(llm_tokens_used) as total_tokens,
  COUNT(DISTINCT user_id) as unique_users_analyzed
FROM campaign_executions ce
JOIN email_queue eq ON ce.id = eq.campaign_execution_id
WHERE started_at > NOW() - INTERVAL '30 days'
GROUP BY DATE(started_at)
ORDER BY date DESC;
```

3. **Email Engagement:**
```sql
SELECT
  status,
  COUNT(*) as count,
  ROUND(COUNT(*)::numeric / SUM(COUNT(*)) OVER () * 100, 2) as percentage
FROM email_logs
WHERE created_at > NOW() - INTERVAL '7 days'
GROUP BY status;
```

## Troubleshooting

### Issue: Users not receiving login emails
**Solution:**
1. Check Resend domain verification status
2. Verify SMTP settings in Supabase Auth
3. Check `email_logs` for error messages

### Issue: Cron job not triggering
**Solution:**
1. Verify `CRON_SECRET` is set correctly
2. Check Vercel logs for errors
3. Manually trigger via API to test logic

### Issue: LLM costs too high
**Solution:**
1. Review cost per campaign in `campaign_executions`
2. Consider reducing `papersPerUser` in campaign config
3. Cache user profiles longer (update `getOrAnalyzeProfile` logic)

### Issue: Emails going to spam
**Solution:**
1. Verify SPF, DKIM, DMARC records
2. Add unsubscribe link (already included in templates)
3. Monitor bounce rates in Resend dashboard
4. Consider warming up domain with gradual rollout

## Success Criteria

- [ ] All database migrations applied successfully
- [ ] All tests passing (database + unit tests)
- [ ] User signup creates profile and email preferences
- [ ] Manual campaign trigger works end-to-end
- [ ] Cron jobs scheduled in Vercel
- [ ] First automated campaign runs successfully
- [ ] Emails delivered with <5% bounce rate
- [ ] LLM costs within budget (<$1 per 100 users)
- [ ] Monitoring queries return expected data
- [ ] No errors in Vercel logs

## Notes

- Weekly recommendations: Mondays at 9 AM UTC
- Weekly digest: Wednesdays at 10 AM UTC
- Estimated LLM cost: ~$0.01 per user per week
- Estimated Resend cost: $0.00 (100k emails/month free tier)
- Processing time: ~2 minutes per 100 users
