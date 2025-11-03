# Deployment Guide

## Prerequisites

1. **Node.js 18+** installed (via nvm)
2. **Supabase account** (free tier)
3. **Vercel account** (hobby/free tier)

## Step 1: Set up Supabase

1. Go to [supabase.com](https://supabase.com) and create a new project
2. Wait for the project to be ready (2-3 minutes)
3. Go to **SQL Editor** and run the migration file:
   - Copy contents from `supabase/migrations/001_initial_schema.sql`
   - Run the SQL
4. Go to **Storage** and create a public bucket named `previews`
5. Go to **Settings > API** and copy:
   - Project URL
   - `anon` public key
   - `service_role` key (keep this secret!)

## Step 2: Configure Environment Variables

Create/update `.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key_here
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key_here
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Optional - leave empty for now
STRIPE_PUBLIC_KEY=
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
CRON_SECRET=
```

## Step 3: Test Locally

```bash
# Install dependencies
pnpm install

# Run dev server
pnpm dev
```

Visit http://localhost:3000

## Step 4: Deploy to Vercel

### Via Vercel CLI:

```bash
# Install Vercel CLI
npm i -g vercel

# Deploy
vercel

# Follow prompts to link/create project
```

### Via Vercel Dashboard:

1. Go to [vercel.com](https://vercel.com)
2. Click **Import Project**
3. Import your GitHub/GitLab repository
4. Configure:
   - **Framework**: Next.js
   - **Build Command**: `pnpm build`
   - **Output Directory**: `.next`
5. Add environment variables (same as `.env.local` but update `NEXT_PUBLIC_APP_URL` to your Vercel domain)
6. Deploy!

## Step 5: Configure Vercel Cron Jobs

The `vercel.json` file already contains the cron configuration:

- **Slate generation**: Runs daily at 3:00 AM
- **Paper ingestion**: Runs daily at 3:15 AM

These will automatically be deployed with your project.

To secure cron endpoints (optional):

1. Add `CRON_SECRET` to Vercel environment variables
2. Vercel will automatically send this as `Authorization: Bearer ${CRON_SECRET}` header

## Step 6: Update Supabase Auth Settings

1. In Supabase Dashboard, go to **Authentication > URL Configuration**
2. Add your Vercel domain to **Site URL**: `https://your-app.vercel.app`
3. Add to **Redirect URLs**:
   - `https://your-app.vercel.app/**`
   - `http://localhost:3000/**` (for local dev)

## Step 7: Create PWA Icons

You need to create two icon files:

- `public/icon-192.png` (192x192px)
- `public/icon-512.png` (512x512px)

Use any tool like [RealFaviconGenerator](https://realfavicongenerator.net/) or create simple ones with your logo.

## Testing the Deployment

1. Visit your Vercel URL
2. Click "Try now"
3. Select categories or add seed papers
4. Test swiping (anonymous should work)
5. Test magic link authentication
6. Verify saved papers appear in `/me/saved`

## Monitoring

- **Vercel Logs**: Check function logs in Vercel dashboard
- **Supabase Logs**: Check database queries and auth logs
- **Cron Jobs**: Verify they run in Vercel > Project > Cron

## Troubleshooting

### Build fails

- Check all environment variables are set
- Ensure Node.js version is 18+
- Check TypeScript errors: `pnpm tsc --noEmit`

### Auth not working

- Verify Supabase redirect URLs include your domain
- Check browser console for errors
- Ensure cookies are enabled

### Papers not loading

- Check arXiv API is accessible
- Verify Supabase tables have RLS policies configured
- Check API route logs in Vercel

### Quota not working

- Ensure user is authenticated
- Check `user_quotas` table is created
- Verify RLS policies allow user to read/write their quota

## Free Tier Limits

- **Vercel Hobby**: 100GB bandwidth, 100 hours execution
- **Supabase Free**: 500MB database, 1GB storage, 50MB file uploads
- **arXiv API**: Rate limited to ~1 request/3 seconds

These limits are sufficient for an MVP with moderate usage.
