# Database Schema Documentation

Complete reference for PaperSwipe's Supabase database structure.

## Overview

The database consists of 13 tables across 3 migration files:
- **001_initial_schema.sql**: Core functionality (papers, users, interactions, quotas)
- **002_projects.sql**: Projects, promo codes, subscription tiers
- **003_admin_system.sql**: Admin roles, audit logging, RLS policies

All tables use Row Level Security (RLS) to ensure data isolation.

---

## Tables

### 1. `papers`

Stores arXiv paper metadata. Papers are only inserted when a user interacts with them.

**Columns:**
- `id` (text, PK): arXiv base ID without version (e.g., "2501.01234")
- `version` (int): Paper version number
- `title` (text): Paper title
- `abstract` (text): Paper abstract
- `authors` (jsonb): Array of author names
- `categories` (text[]): arXiv category tags (e.g., ["cs.AI", "cs.LG"])
- `published_at` (timestamptz): Publication date
- `pdf_url` (text): URL to PDF on arXiv
- `abs_url` (text): URL to abstract page on arXiv
- `code_url` (text, nullable): URL to code repository
- `preview_url` (text, nullable): Supabase Storage URL for first-page preview
- `first_seen_at` (timestamptz): When paper was first added to our database

**Indexes:**
- `idx_papers_categories` (GIN): Fast category filtering
- `idx_papers_published_at` (DESC): Sort by recent papers

**RLS Policies:**
- Public read access (anyone can view papers)

---

### 2. `profiles`

User account information. Created automatically when a user signs up.

**Columns:**
- `user_id` (uuid, PK): References `auth.users(id)`
- `created_at` (timestamptz): Account creation date
- `seed_categories` (text[]): User's preferred arXiv categories
- `display_name` (text, nullable): User's display name
- `subscription_tier` (text): "free" or "pro" (default: "free")
- `role` (text): "user" or "admin" (default: "user")

**Constraints:**
- `subscription_tier` must be one of: 'free', 'pro'
- `role` must be one of: 'user', 'admin'

**RLS Policies:**
- Users can view/update only their own profile
- Admins can view/update all profiles

**Triggers:**
- `create_default_project()`: Auto-creates "Bookmarks" project on signup

---

### 3. `interactions`

Tracks user actions on papers (hot swipe, skip, bookmark).

**Columns:**
- `user_id` (uuid): References `auth.users(id)`
- `paper_id` (text): References `papers(id)`
- `action` (text): "hot", "skip", or "bookmark"
- `created_at` (timestamptz): When interaction occurred

**Primary Key:** `(user_id, paper_id)` - Last action wins

**Constraints:**
- `action` must be one of: 'hot', 'skip', 'bookmark'

**Indexes:**
- `idx_interactions_user_id`: Fast user lookups
- `idx_interactions_action`: Filter by action type

**RLS Policies:**
- Users can only view/insert/update their own interactions

---

### 4. `user_quotas`

Daily usage limits for free tier users.

**Columns:**
- `user_id` (uuid): References `auth.users(id)`
- `date` (date): Quota date (resets daily)
- `rights_used` (int): Number of hot swipes used today
- `bookmarks_used` (int): Number of bookmarks used today

**Primary Key:** `(user_id, date)`

**Default Limits:**
- `rights_used`: 10/day
- `bookmarks_used`: 5/day
- Pro users: Unlimited

**RLS Policies:**
- Users can only view/update their own quotas

---

### 5. `daily_slates`

Pre-generated daily paper decks for each user (future feature).

**Columns:**
- `user_id` (uuid): References `auth.users(id)`
- `date` (date): Slate date
- `paper_ids` (text[]): Ordered list of paper IDs
- `generated_at` (timestamptz): When slate was generated

**Primary Key:** `(user_id, date)`

**RLS Policies:**
- Users can only view their own slates

---

### 6. `seed_sets`

Persisted seed paper collections (for recommendation engine).

**Columns:**
- `user_id` (uuid): References `auth.users(id)`
- `created_at` (timestamptz): When seed set was created
- `arxiv_ids` (text[]): Array of arXiv IDs

**Primary Key:** `(user_id, created_at)`

**RLS Policies:**
- Users can only view their own seed sets

---

### 7. `projects`

User-created collections for organizing saved papers.

**Columns:**
- `id` (uuid, PK): Project ID
- `user_id` (uuid): References `auth.users(id)`
- `name` (text): Project name
- `is_default` (boolean): Whether this is the default "Bookmarks" project
- `created_at` (timestamptz): When project was created

**Constraints:**
- Unique `(user_id, name)`
- Free tier: Max 2 custom projects + 1 default "Bookmarks"
- Pro tier: Unlimited projects

**RLS Policies:**
- Users can only CRUD their own projects

**Triggers:**
- `check_project_limit()`: Enforces subscription tier limits before insert

---

### 8. `project_papers`

Junction table linking papers to projects.

**Columns:**
- `project_id` (uuid): References `projects(id)`
- `paper_id` (text): References `papers(id)`
- `added_at` (timestamptz): When paper was added to project

**Primary Key:** `(project_id, paper_id)`

**RLS Policies:**
- Users can only manage papers in their own projects

---

### 9. `promo_codes`

Promotional/discount codes for subscription upgrades.

**Columns:**
- `code` (text, PK): Unique promo code (uppercase)
- `type` (text): "discount" or "free_forever"
- `discount_percent` (int, nullable): Percentage off (for discount type)
- `max_uses` (int, nullable): Maximum redemptions (null = unlimited)
- `current_uses` (int): Current redemption count
- `expires_at` (timestamptz, nullable): Expiration date (null = never expires)
- `created_at` (timestamptz): When code was created

**Constraints:**
- `type` must be one of: 'discount', 'free_forever'

**RLS Policies:**
- Anyone can view active codes (not expired, not exhausted)
- Only admins can insert/update/delete codes

**Examples:**
```sql
-- Founder promo (free pro forever)
INSERT INTO promo_codes (code, type, max_uses)
VALUES ('FOUNDER2025', 'free_forever', 100);

-- 50% discount code
INSERT INTO promo_codes (code, type, discount_percent, max_uses, expires_at)
VALUES ('EARLY50', 'discount', 50, 500, '2025-12-31');
```

---

### 10. `user_promo_codes`

Tracks which users have redeemed which promo codes.

**Columns:**
- `user_id` (uuid): References `auth.users(id)`
- `code` (text): References `promo_codes(code)`
- `redeemed_at` (timestamptz): When code was redeemed

**Primary Key:** `(user_id, code)` - Prevents duplicate redemptions

**RLS Policies:**
- Users can only view their own redemptions

---

### 11. `admin_emails`

Whitelist of email addresses allowed admin access.

**Columns:**
- `email` (text, PK): Admin email address
- `created_at` (timestamptz): When email was added
- `created_by` (uuid, nullable): Admin who added this email

**RLS Policies:**
- Only admins can view/insert/delete entries

**Triggers:**
- `check_admin_email()`: Auto-promotes users with matching emails to admin role

---

### 12. `admin_audit_log`

Audit trail for all admin actions.

**Columns:**
- `id` (uuid, PK): Log entry ID
- `admin_user_id` (uuid): References `auth.users(id)` (who performed action)
- `action` (text): Action type (e.g., "create_promo_code", "update_user_tier")
- `target_table` (text, nullable): Table affected
- `target_id` (text, nullable): ID of affected record
- `details` (jsonb, nullable): Additional action details
- `created_at` (timestamptz): When action occurred

**Indexes:**
- `idx_admin_audit_log_admin_user_id`: Filter by admin
- `idx_admin_audit_log_created_at` (DESC): Sort by recent actions

**RLS Policies:**
- Only admins can view/insert logs

---

## Migrations

### Running Migrations

Run migrations in order via Supabase SQL Editor:

1. **001_initial_schema.sql** - Core tables
2. **002_projects.sql** - Projects and promo codes
3. **003_admin_system.sql** - Admin system

### Creating New Migrations

```sql
-- supabase/migrations/004_your_feature.sql
-- Add your schema changes here

-- Always include rollback instructions in comments
```

---

## Row Level Security (RLS)

All tables have RLS enabled. Policies ensure:
- Users only see their own data
- Admins can view all data
- Public endpoints (like papers) remain accessible

**Example Policy:**
```sql
-- Users can only view their own interactions
CREATE POLICY "Users can view own interactions"
  ON interactions FOR SELECT
  USING (auth.uid() = user_id);
```

---

## Indexes & Performance

**Heavily indexed tables:**
- `papers`: Categories (GIN), published_at
- `interactions`: user_id, action
- `admin_audit_log`: admin_user_id, created_at

**Query optimization tips:**
- Use `.select('specific, columns')` instead of `.select('*')`
- Leverage indexes for WHERE clauses
- Use pagination for large result sets

---

## Quota System

**Free Tier Limits:**
- 10 hot swipes per day
- 5 bookmarks per day
- 2 custom projects + 1 default

**Pro Tier:**
- Unlimited swipes
- Unlimited bookmarks
- Unlimited projects

**Enforcement:**
- Server-side in `/api/interactions` route
- Uses `user_quotas` table with daily resets
- Quotas checked BEFORE interaction is saved

---

## Admin System

**Setup Admin Account:**
```sql
-- 1. Insert email into whitelist
INSERT INTO admin_emails (email) VALUES ('admin@example.com');

-- 2. After user signs up, promote to admin
UPDATE profiles SET role = 'admin'
WHERE user_id = (SELECT id FROM auth.users WHERE email = 'admin@example.com');
```

**Admin Capabilities:**
- View dashboard stats
- Create/edit/delete promo codes
- Search and manage users
- Upgrade users to pro tier
- All actions are logged in `admin_audit_log`

---

## Environment Variables

Required for database operations:

```bash
# Public (client-side)
NEXT_PUBLIC_SUPABASE_URL=https://xxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key

# Private (server-side only)
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
```

**Security Notes:**
- `anon` key is safe to expose (limited by RLS)
- `service_role` key bypasses RLS - NEVER expose to client
- Use `createClient()` for user-scoped operations
- Use `createServiceClient()` only for admin/system operations

---

## Common Queries

**Get user's saved papers:**
```sql
SELECT p.* FROM papers p
JOIN interactions i ON p.id = i.paper_id
WHERE i.user_id = 'user-uuid' AND i.action = 'hot'
ORDER BY i.created_at DESC;
```

**Get user's daily quota:**
```sql
SELECT * FROM user_quotas
WHERE user_id = 'user-uuid' AND date = CURRENT_DATE;
```

**Get all active promo codes:**
```sql
SELECT * FROM promo_codes
WHERE (expires_at IS NULL OR expires_at > NOW())
  AND (max_uses IS NULL OR current_uses < max_uses);
```

**Get user stats for admin:**
```sql
SELECT
  COUNT(*) FILTER (WHERE action = 'hot') AS hot_count,
  COUNT(*) FILTER (WHERE action = 'skip') AS skip_count,
  COUNT(*) FILTER (WHERE action = 'bookmark') AS bookmark_count
FROM interactions
WHERE user_id = 'user-uuid';
```

---

## Backup & Restore

**Supabase automatic backups:**
- Daily backups on paid plans
- Point-in-time recovery available
- Access via Supabase Dashboard → Database → Backups

**Manual backup:**
```bash
# Using Supabase CLI
supabase db dump > backup.sql

# Restore
supabase db reset
psql $DATABASE_URL < backup.sql
```

---

## Troubleshooting

**Issue: RLS blocking queries**
```
Solution: Check user is authenticated and policy allows the operation
```

**Issue: Quota not resetting**
```
Solution: user_quotas uses date (not datetime), should reset automatically at midnight UTC
```

**Issue: Papers not inserting**
```
Solution: Check foreign key constraint - paper must exist before interaction
Our fix: Upsert paper in /api/interactions before creating interaction
```

**Issue: Admin access denied**
```
Solution: Verify user has role='admin' in profiles table
Check: SELECT role FROM profiles WHERE user_id = auth.uid();
```

---

## Related Documentation

- [QUICKSTART.md](./QUICKSTART.md) - Setup instructions
- [DEPLOYMENT.md](./DEPLOYMENT.md) - Production deployment
- [README.md](./README.md) - Project overview
