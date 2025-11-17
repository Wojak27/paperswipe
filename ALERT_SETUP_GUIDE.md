# Alert System - Quick Setup Guide

## ✅ Implementation Status: COMPLETE

The alert system is fully implemented! Here's what's ready:

### Backend (100% Complete)
- ✅ Database schema with tier enforcement
- ✅ Alert management APIs (create/update/delete/preview)
- ✅ Related papers hybrid algorithm (vector + Semantic Scholar + co-citation)
- ✅ arXiv search extensions (keyword/author/category)
- ✅ Daily cron job processor
- ✅ Feed integration (alerts appear first in slate)

### Frontend (100% Complete)
- ✅ Alert Management Section in Settings
- ✅ Create Alert Modal with 3-step wizard
- ✅ Alert preview functionality
- ✅ Alert badge component for swipe deck
- ✅ Tier-based UI enforcement

---

## 🚀 Quick Start (5 minutes)

### 1. Database is Ready ✓
You mentioned "supabase is done" - the migration `013_alert_system.sql` should be applied.

**Verify:**
```sql
-- In Supabase SQL Editor:
SELECT COUNT(*) FROM scholar_alerts;
-- Should return 0 (or error if table doesn't exist)
```

### 2. Set Up Cron Job

Add to `vercel.json` in your project root:

```json
{
  "crons": [{
    "path": "/api/cron/process-alerts",
    "schedule": "30 6 * * *"
  }]
}
```

**Or** use GitHub Actions:

Create `.github/workflows/alert-cron.yml`:
```yaml
name: Process Alerts Daily
on:
  schedule:
    - cron: '30 6 * * *'  # 6:30 AM UTC
  workflow_dispatch:  # Allow manual trigger

jobs:
  process-alerts:
    runs-on: ubuntu-latest
    steps:
      - name: Call alert processing endpoint
        run: |
          curl -X POST https://your-app.vercel.app/api/cron/process-alerts \
            -H "Authorization: Bearer ${{ secrets.CRON_SECRET }}"
```

**Optional:** Add `CRON_SECRET` to `.env.local` for security:
```bash
CRON_SECRET=your-random-secret-here
```

### 3. Test the UI

1. **Start your dev server**:
   ```bash
   npm run dev
   ```

2. **Navigate to Settings**:
   ```
   http://localhost:3000/me/settings
   ```

3. **Create an alert**:
   - Click "Create Alert"
   - Choose "Keyword Search"
   - Enter query: "machine learning"
   - Click "Preview" to see results
   - Name it: "ML Papers"
   - Click "Create Alert"

4. **Manually trigger cron** (optional):
   ```bash
   curl -X POST http://localhost:3000/api/cron/process-alerts
   ```

5. **Check your feed**:
   - Papers from alerts will appear first in your daily slate
   - Look for the bell badge on papers

---

## 📍 Where to Find Things

### User Interface
- **Settings Page**: `/me/settings` - Manage alerts section added
- **Alert Management**: Top of settings page, below account info
- **Create Alert**: Click the "Create Alert" button

### API Endpoints
- `GET /api/alerts` - List user's alerts
- `POST /api/alerts` - Create new alert
- `PATCH /api/alerts/[id]` - Update alert
- `DELETE /api/alerts/[id]` - Delete alert
- `POST /api/alerts/preview` - Preview results before creating
- `GET /api/papers/[paperId]/related` - Related papers (hybrid algorithm)
- `POST /api/cron/process-alerts` - Daily processing job

### Components
- `AlertManagementSection.tsx` - Main management UI
- `CreateAlertModal.tsx` - 3-step alert creation wizard
- `AlertBadge.tsx` - Badge for swipe deck

### Libraries
- `lib/alert-papers.ts` - Alert paper utilities
- `lib/arxiv.ts` - Search functions added
- `lib/slate-generator.ts` - Alert injection added

---

## 🎯 How to Use (User Perspective)

### Creating Alerts

**1. Keyword Alert** (Track specific topics)
```
Type: Keyword Search
Query: "transformers attention mechanism"
Categories: cs.AI, cs.LG (optional)
```

**2. Author Alert** (Follow researchers)
```
Type: Author Tracking
Author Name: "Geoffrey Hinton"
```

**3. Category Alert** (Monitor arXiv categories)
```
Type: Category Monitoring
Categories: cs.CV, cs.RO
```

**4. Related Papers Alert** (Find similar papers)
```
Type: Related Papers
Seed Paper ID: 2103.00020
```

### What Happens Daily

1. **6:30 AM UTC**: Cron job runs
2. **Discovery**: Finds new papers matching each alert
3. **Queueing**: Adds papers to user's feed
4. **Next login**: Papers appear first in swipe deck with badges

---

## 🧪 Testing Checklist

- [ ] Create a keyword alert → Shows in list
- [ ] Preview alert → Shows sample papers
- [ ] Free user tries to create 2nd alert → Gets upgrade message
- [ ] Toggle alert on/off → Updates immediately
- [ ] Delete alert → Removes from list
- [ ] Run cron job manually → Papers added to queue
- [ ] Generate slate → Alert papers appear first
- [ ] View badge in swipe deck → Shows alert name

---

## 🔧 Troubleshooting

### "Unauthorized" Error from API
**Cause**: Not logged in
**Solution**: APIs require authentication. Use the UI or log in first.

### No Papers in Alert
**Possible causes**:
1. Query too specific → Try broader terms
2. Recently checked → Wait 24 hours
3. No new papers in categories → Normal for some categories

**Debug**:
```bash
# Check alert queue
SELECT * FROM alert_feed_queue WHERE user_id = 'your-user-id';

# Check alert status
SELECT * FROM scholar_alerts WHERE user_id = 'your-user-id';
```

### Cron Job Not Running
**Verify**:
1. Check Vercel deployment logs
2. Ensure `vercel.json` is committed
3. Test manually: `curl -X POST https://your-app/api/cron/process-alerts`

### Papers Not in Feed
**Check**:
1. Has cron job run today? (Check `last_checked_at`)
2. Are papers in queue? (Check `alert_feed_queue`)
3. Has slate been generated? (May need to wait for next generation)

---

## 📊 Monitoring

### Key Metrics to Watch

```sql
-- Total active alerts
SELECT COUNT(*) FROM scholar_alerts WHERE is_active = true;

-- Papers discovered today
SELECT COUNT(*) FROM alert_papers
WHERE discovered_at >= CURRENT_DATE;

-- Most popular alert types
SELECT alert_type, COUNT(*)
FROM scholar_alerts
GROUP BY alert_type;

-- Users with alerts
SELECT COUNT(DISTINCT user_id)
FROM scholar_alerts
WHERE is_active = true;
```

### Logs to Monitor

```
[Alert Cron] Processing N active alerts
[Alert Cron] Found X new papers for alert Y
[Alert Papers] Found N alert papers for user
```

---

## 💡 Tips & Best Practices

### For Users
- **Start broad**: Use general keywords, narrow down if too many results
- **Use categories**: Helps filter out irrelevant papers
- **Preview first**: Always preview before creating to ensure good results
- **Related papers**: Great for deep dives into specific research areas

### For Admins
- **Monitor cron logs**: Check daily for errors
- **Rate limits**: arXiv allows 3 req/sec, Semantic Scholar 100 req/sec
- **Database growth**: Each alert discovery creates rows in `alert_papers`
- **Consider cleanup**: Archive old alert_papers after N days

---

## 🎉 You're Done!

The alert system is ready to use! Users can now:
1. Create up to 1 alert (free) or unlimited (pro)
2. Get daily paper recommendations matching their interests
3. See alert papers first in their swipe feed
4. Track keywords, authors, categories, or related papers

### What's Next?

Optional enhancements (not required):
- Email notifications in addition to swiping
- Alert analytics dashboard
- Suggested alerts based on user's library
- Weekly digest option

---

## 📚 Full Documentation

See [ALERT_SYSTEM_README.md](ALERT_SYSTEM_README.md) for:
- Complete API documentation
- Architecture diagrams
- Database schema details
- Advanced configuration options
- Cost analysis
- Future enhancement ideas
