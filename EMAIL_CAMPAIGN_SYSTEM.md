# Email Campaign System - Implementation Summary

## Overview

I've built a complete automated email campaign system with LLM-powered personalization for PaperSwipe. The system analyzes user behavior, generates personalized paper recommendations, and sends automated weekly emails.

## What Was Built

### 1. Database Schema
**Files:**
- `supabase/migrations/016_email_system.sql` - Core email system tables
- `supabase/migrations/017_user_interest_profiles.sql` - LLM profile system
- `supabase/migrations/018_fix_email_system.sql` - Safe migration patterns
- `supabase/migrations/019_ensure_core_schema.sql` - Profile creation fix

**Tables Created:**
- `email_templates` - Reusable email templates
- `email_campaigns` - Campaign management
- `email_logs` - Individual email tracking
- `user_email_preferences` - User subscription preferences
- `support_tickets` + `support_ticket_replies` - Support system
- `user_interest_profiles` - LLM-generated user interests
- `campaign_executions` - Campaign run tracking with LLM cost
- `email_queue` - Batch email processing queue

### 2. LLM Integration
**File:** `lib/llm/openrouter.ts`

**Features:**
- OpenRouter integration with Claude 3.5 Sonnet
- User interest profile generation from swipe history
- Personalized paper selection with explanations
- Subject line generation
- Cost and token usage tracking

**Example Usage:**
```typescript
const llm = getLLM();

// Analyze user's liked papers
const profile = await llm.generateUserInterestProfile(papers);
// Returns: interests, keywords, categories, researchFocus, confidence

// Select personalized papers
const result = await llm.selectPersonalizedPapers(profile, candidates, 10);
// Returns: selectedPapers with relevanceReason, keyInsight, relevanceScore
```

### 3. User Analysis Engine
**File:** `lib/email-campaigns/user-analyzer.ts`

**Features:**
- Analyzes last 50 liked/saved papers per user
- Generates interest profiles with confidence scores
- Caches profiles (refreshes if >7 days old or <5 papers analyzed)
- Batch processing with rate limiting

**Example Usage:**
```typescript
const analyzer = new UserAnalyzer();

// Get or analyze user profile
const profile = await analyzer.getOrAnalyzeProfile(userId);

// Batch analyze multiple users
const profiles = await analyzer.batchAnalyzeUsers(userIds);
```

### 4. Recommendation Engine
**File:** `lib/email-campaigns/recommendation-engine.ts`

**Features:**
- Fetches candidate papers from last 30 days
- Filters by user's categories and keywords
- Excludes already-seen papers
- Uses LLM for final selection and personalization
- Fallback to trending papers if profile confidence is low

**Example Usage:**
```typescript
const engine = new RecommendationEngine();

const result = await engine.generateRecommendations(profile, 10);
// Returns: recommendations[], tokensUsed, llmCost
```

### 5. Email Templates
**File:** `lib/email-campaigns/email-templates.ts`

**Three Template Types:**

1. **Weekly Recommendations** - Personalized paper picks
   - Shows 10 papers with relevance scores
   - Explains why each paper matches user interests
   - Includes key insights for each paper
   - Links to arXiv and PaperSwipe

2. **Weekly Digest** - Tip of the week
   - Research tips and best practices
   - Lighter content for engagement

3. **Re-engagement** - Win back inactive users
   - Shows 3 paper previews
   - Encourages users to return

**Features:**
- HTML and plain text versions
- XSS protection (HTML escaping)
- Responsive design
- Unsubscribe and preferences links
- Mobile-friendly styling

### 6. Resend API Integration
**File:** `lib/email-campaigns/resend-client.ts`

**Features:**
- Single email sending
- Batch sending (up to 100 per request)
- Automatic batching for larger lists
- Rate limiting (1 second between batches)
- Domain verification
- Email delivery statistics
- Error handling and retry logic

**Example Usage:**
```typescript
const resend = getResendClient();

// Send single email
await resend.sendEmail({
  to: 'user@example.com',
  subject: 'Your Weekly Papers',
  html: '<p>Content</p>',
  tags: [{ name: 'campaign', value: 'weekly' }]
});

// Send batch
await resend.sendBatch(requests);
```

### 7. Campaign Sender
**File:** `lib/email-campaigns/campaign-sender.ts`

**Complete Campaign Orchestration:**
1. Creates campaign execution record
2. Gets target users based on preferences
3. Processes users in batches (10 at a time)
4. For each user:
   - Analyzes interests with LLM
   - Generates personalized recommendations
   - Creates email from template
   - Queues for sending
5. Sends all queued emails via Resend
6. Tracks success/failure rates
7. Records LLM usage and costs
8. Updates execution status

**Features:**
- Batch processing with configurable delays
- Automatic retry with exponential backoff
- Comprehensive error handling
- LLM cost tracking
- Status monitoring

**Example Usage:**
```typescript
const sender = new CampaignSender();

const stats = await sender.executeCampaign({
  campaignId: 'xxx',
  campaignType: 'weekly_recommendations',
  papersPerUser: 10,
  maxUsersPerBatch: 10,
  batchDelayMs: 2000
});

// Returns: usersTargeted, emailsSent, emailsFailed, llmCalls, llmCost, etc.
```

### 8. Cron Jobs
**Files:**
- `app/api/cron/campaigns/route.ts` - API endpoint
- `vercel.json` - Cron configuration

**Schedule:**
- Mondays 9 AM UTC: Weekly recommendations
- Wednesdays 10 AM UTC: Weekly digest

**Features:**
- Bearer token authentication (CRON_SECRET)
- Prevents duplicate executions
- Auto-creates campaigns if missing
- Full error handling and logging

### 9. Testing Suite

**Database Tests:**
- `tests/database/email-system.test.sql`
- Verifies all tables, indexes, triggers, policies exist
- Tests campaign workflow end-to-end
- Safe rollback after testing

**Unit Tests:**
- `tests/unit/email-templates.test.ts` - Template generation, HTML escaping, validation
- `tests/unit/resend-client.test.ts` - API calls, batching, error handling

## Architecture Diagram

```
User Swipes Papers
       ↓
   Supabase DB (interactions)
       ↓
Weekly Cron Trigger (Monday 9 AM)
       ↓
CampaignSender.executeCampaign()
       ↓
   ┌─────────────────┐
   │  User Analyzer  │ → OpenRouter/Claude
   └─────────────────┘
       ↓
   user_interest_profiles (cached)
       ↓
   ┌──────────────────────┐
   │ Recommendation Engine│ → OpenRouter/Claude
   └──────────────────────┘
       ↓
   PersonalizedRecommendations[]
       ↓
   ┌──────────────────┐
   │ Email Templates  │
   └──────────────────┘
       ↓
   HTML + Text Email
       ↓
   email_queue
       ↓
   ┌──────────────┐
   │ Resend API   │ → User's Inbox
   └──────────────┘
       ↓
   email_logs (tracking)
```

## Cost Estimates

### LLM Costs (OpenRouter + Claude 3.5 Sonnet)
- ~$0.01 per user per campaign
- For 1,000 users: ~$10 per week
- For 10,000 users: ~$100 per week

**Breakdown:**
- User analysis: ~500 tokens (~$0.005)
- Paper selection: ~500 tokens (~$0.005)
- Total: ~1,000 tokens per user (~$0.01)

### Email Costs (Resend)
- Free tier: 100,000 emails/month
- Beyond free tier: $20/month for 500,000 emails
- Effectively $0 for most usage

### Total Monthly Cost Estimate
- 1,000 users: ~$40/month
- 10,000 users: ~$400/month
- 50,000 users: ~$2,000/month

## Performance

### Processing Time
- 10 users: ~30 seconds
- 100 users: ~5 minutes
- 1,000 users: ~45 minutes
- Bottleneck: LLM API calls (batched with delays)

### Optimizations Implemented
1. Profile caching (7-day TTL)
2. Batch processing (10 users at a time)
3. Rate limiting between batches
4. Parallel LLM calls where possible
5. Database query optimization with indexes

## Monitoring

### Key Queries

**Campaign Success Rate:**
```sql
SELECT
  DATE(started_at) as date,
  COUNT(*) as total_campaigns,
  AVG(emails_sent::numeric / NULLIF(emails_queued, 0) * 100) as delivery_rate
FROM campaign_executions
WHERE started_at > NOW() - INTERVAL '30 days'
GROUP BY DATE(started_at);
```

**LLM Cost Tracking:**
```sql
SELECT
  DATE(started_at) as date,
  SUM(llm_cost_usd) as total_cost,
  SUM(llm_tokens_used) as total_tokens
FROM campaign_executions
WHERE started_at > NOW() - INTERVAL '30 days'
GROUP BY DATE(started_at);
```

**Email Engagement:**
```sql
SELECT status, COUNT(*), ROUND(COUNT(*)::numeric / SUM(COUNT(*)) OVER () * 100, 2) as pct
FROM email_logs
WHERE created_at > NOW() - INTERVAL '7 days'
GROUP BY status;
```

## Deployment Steps

See [DEPLOYMENT_CHECKLIST.md](./DEPLOYMENT_CHECKLIST.md) for complete step-by-step instructions.

**Quick Summary:**
1. Apply migrations 016, 017, 018, 019 in Supabase
2. Run database test suite
3. Set environment variables (RESEND_API_KEY, CRON_SECRET, etc.)
4. Verify Resend domain
5. Deploy to Vercel
6. Test manual campaign trigger
7. Monitor first automated run

## Next Steps (Not Implemented Yet)

The following features are planned but not yet built:

1. **Analytics Tracking**
   - Email open tracking
   - Click tracking
   - Link analytics

2. **User Email Preferences UI**
   - Allow users to manage subscriptions
   - Set email frequency
   - Update preferences

3. **Advanced Campaign Types**
   - Re-engagement for inactive users (structure ready, needs activation)
   - Onboarding series for new users
   - Custom announcement campaigns

4. **A/B Testing**
   - Test different subject lines
   - Test different template layouts
   - Optimize send times

5. **Unsubscribe Flow**
   - One-click unsubscribe page
   - Feedback collection
   - Re-subscription options

## Files Created

### Core System
- `lib/llm/openrouter.ts` - LLM integration
- `lib/email-campaigns/user-analyzer.ts` - User profiling
- `lib/email-campaigns/recommendation-engine.ts` - Paper selection
- `lib/email-campaigns/email-templates.ts` - HTML email generation
- `lib/email-campaigns/resend-client.ts` - Email sending
- `lib/email-campaigns/campaign-sender.ts` - Campaign orchestration

### API & Cron
- `app/api/cron/campaigns/route.ts` - Cron endpoint

### Database
- `supabase/migrations/016_email_system.sql`
- `supabase/migrations/017_user_interest_profiles.sql`
- `supabase/migrations/018_fix_email_system.sql`
- `supabase/migrations/019_ensure_core_schema.sql`

### Tests
- `tests/database/email-system.test.sql`
- `tests/unit/email-templates.test.ts`
- `tests/unit/resend-client.test.ts`

### Documentation
- `EMAIL_CAMPAIGN_SYSTEM.md` (this file)
- `DEPLOYMENT_CHECKLIST.md`

## Security Considerations

1. **HTML Escaping** - All user-generated content is escaped to prevent XSS
2. **RLS Policies** - Row-level security on all tables
3. **Cron Authentication** - Bearer token verification for cron endpoints
4. **Rate Limiting** - Batch delays prevent API abuse
5. **Unsubscribe Links** - Required by CAN-SPAM compliance
6. **SMTP Security** - Uses Resend's verified infrastructure

## Maintenance

### Regular Tasks
- Monitor LLM costs weekly
- Check email delivery rates
- Review bounced emails
- Update templates seasonally
- Analyze engagement metrics

### Alerts to Set Up
- Campaign execution failures
- Email delivery rate < 95%
- LLM cost spike (>$50/day)
- Cron job failures

## Support

For issues or questions:
1. Check Vercel logs for runtime errors
2. Review `campaign_executions` table for status
3. Check `email_logs` for delivery issues
4. Verify Resend dashboard for email stats
5. Test manually via `/api/cron/campaigns` endpoint
