# Quick Start Guide

Get the "Tinder for arXiv" MVP running in 5 minutes!

## 1. Install Dependencies

```bash
# Make sure you have Node.js 18+ installed
# Recommended: use nvm
# nvm install --lts
# nvm use --lts

# Install dependencies
pnpm install
```

## 2. Set Up Supabase

1. Create account at [supabase.com](https://supabase.com)
2. Create a new project
3. Go to SQL Editor and run the migrations **in order**:

   **Migration 001 - Core Schema**
   ```sql
   -- Copy/paste the entire contents of:
   supabase/migrations/001_initial_schema.sql
   ```

   **Migration 002 - Projects & Promo Codes**
   ```sql
   -- Copy/paste the entire contents of:
   supabase/migrations/002_projects.sql
   ```

   **Migration 003 - Admin System**
   ```sql
   -- Copy/paste the entire contents of:
   supabase/migrations/003_admin_system.sql
   ```

4. **Set up your admin account**:
   ```sql
   -- After you've signed up via the app, run this with your email:
   INSERT INTO admin_emails (email) VALUES ('your-email@example.com');

   -- Then update your profile to admin role:
   UPDATE profiles SET role = 'admin' WHERE user_id = (
     SELECT id FROM auth.users WHERE email = 'your-email@example.com'
   );
   ```

5. Go to Storage → Create bucket → Name: `previews`, Public: Yes
6. Go to Settings → API:
   - Copy Project URL
   - Copy `anon` public key
   - Copy `service_role` secret key

## 3. Configure Environment

Create `.env.local` and fill in your Supabase credentials:

```bash
# Supabase Configuration
NEXT_PUBLIC_SUPABASE_URL=https://xxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key_here
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key_here

# App Configuration
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Optional: For scheduled jobs (ingest, slate generation)
CRON_SECRET=your_random_secret_here
```

**Important**: Never commit `.env.local` to git! It's already in `.gitignore`.

## 4. Run Development Server

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000)

## 5. Test the App

1. Click "Try now"
2. Select categories (e.g., "Artificial Intelligence", "Machine Learning")
3. Click "Start swiping"
4. Swipe left (skip) or right (hot)
5. Try adding seed papers by pasting arXiv URLs like:
   - https://arxiv.org/abs/2401.01234
   - https://arxiv.org/abs/2312.00011

## Troubleshooting

### Build fails

```bash
# Clean and rebuild
rm -rf .next
pnpm install
pnpm build
```

### No papers loading

- Check that arXiv API is accessible from your location
- Verify Supabase connection (check `.env.local`)
- Look for errors in browser console (F12)

### Auth not working

- Verify Supabase URL configuration includes your domain
- In Supabase Dashboard → Authentication → URL Configuration:
  - Site URL: `http://localhost:3000`
  - Redirect URLs: Add `http://localhost:3000/**`

## 6. Access Admin Panel (Optional)

If you set up an admin account in step 2.4:

1. Sign in to the app with your admin email
2. Visit [http://localhost:3000/admin](http://localhost:3000/admin)
3. Manage:
   - **Dashboard**: View user stats, interactions, promo code usage
   - **Promo Codes**: Create/edit/delete promotional codes
   - **Users**: Search users, upgrade to Pro, manage admin roles

## What's Next?

- **Deploy**: See [DEPLOYMENT.md](DEPLOYMENT.md) for Vercel deployment guide
- **Database Schema**: See [DATABASE.md](DATABASE.md) for complete schema documentation
- **Customize**: Modify categories in `lib/arxiv.ts`
- **Extend**: Add features like collections, sharing, etc.

## Features Included

- ✅ Anonymous browsing (no signup required)
- ✅ Category filtering
- ✅ Seed-based recommendations
- ✅ Magic link authentication
- ✅ Quota system (10 hot/day, 5 bookmarks/day)
- ✅ Saved papers list
- ✅ PDF preview
- ✅ Mobile-first responsive design
- ✅ PWA-ready

## Free Tier Limits

- **Vercel**: 100GB bandwidth, sufficient for MVP
- **Supabase**: 500MB database, 1GB storage
- **arXiv API**: Rate limited, built-in caching included

All sufficient for moderate usage on free tiers!
