# Production Email Deliverability Fix

## Current Status
- ✅ DNS records configured correctly (SPF, DKIM, DMARC)
- ✅ Resend domain verified
- ✅ Professional email template exists
- ❌ Emails going to spam (Gmail) or not delivered (Outlook)
- ❌ New domain with zero reputation

## Immediate Actions (Do These Now)

### 1. Soften DMARC Policy (5 minutes)

Your DMARC is set to `p=quarantine` which tells email providers to be VERY strict. Change it to `p=none` for the first 2-4 weeks.

**In Porkbun DNS:**
Edit `_dmarc.paperswipe.co` TXT record:

**Current (too strict):**
```
v=DMARC1; p=quarantine; rua=mailto:25f8c5e6@mxtoolbox.dmarc-report.com; ruf=mailto:25f8c5e6@forensics.dmarc-report.com; fo=1
```

**Change to (monitoring only):**
```
v=DMARC1; p=none; rua=mailto:25f8c5e6@mxtoolbox.dmarc-report.com; ruf=mailto:25f8c5e6@forensics.dmarc-report.com; fo=1
```

This tells providers: "Monitor but don't block my emails while I'm establishing reputation."

### 2. Add Return-Path Header (2 minutes)

Configure Resend to use a return-path:

In your Resend dashboard → Domain Settings → Add:
```
Return-Path: bounce@paperswipe.co
```

This helps with bounce handling and looks more legitimate.

### 3. Update Supabase Email Template (10 minutes)

You already have a great template at `email-templates/magic-link.html`. Now upload it to Supabase:

1. Go to Supabase Dashboard → Authentication → Email Templates
2. Find "Magic Link" template
3. Replace the HTML with the contents of your `email-templates/magic-link.html`
4. Make sure the subject line is descriptive:
   ```
   Sign in to PaperSwipe - Your secure login link
   ```

### 4. Configure Email Headers in Resend (5 minutes)

Add these headers to improve deliverability:

In your Resend email sending code, add headers:

```typescript
{
  from: 'PaperSwipe <noreply@paperswipe.co>',
  to: email,
  subject: 'Sign in to PaperSwipe - Your secure login link',
  html: emailContent,
  headers: {
    'X-Entity-Ref-ID': `user-${userId}`,
    'List-Unsubscribe': '<https://paperswipe.co/unsubscribe>',
    'X-Priority': '1',
    'Importance': 'high',
  },
}
```

### 5. Test with Mail-Tester (5 minutes)

1. Go to https://www.mail-tester.com
2. Copy the temp email address they give you
3. Try to sign in with that email in your app
4. Check the score (should be 8-10/10)
5. Fix any issues it reports

### 6. Warm Up Your Domain (Next 2 Weeks)

**Week 1:** Send 10-20 test emails per day
- Use your own email addresses
- Open every email
- Mark as "Not Spam" if needed
- Click links in emails

**Week 2:** Gradually increase to 50-100 per day
- Start with real users who are active
- Monitor bounce rates in Resend dashboard

## Code Changes Needed

### Update Resend Client

Edit [lib/email-campaigns/resend-client.ts](lib/email-campaigns/resend-client.ts:58):

```typescript
async sendEmail(emailData: EmailData): Promise<SendEmailResult> {
  try {
    const response = await this.client.emails.send({
      from: 'PaperSwipe <noreply@paperswipe.co>',
      to: emailData.to,
      subject: emailData.subject,
      html: emailData.html,
      text: emailData.text,
      headers: {
        'X-Entity-Ref-ID': emailData.userId ? `user-${emailData.userId}` : 'system',
        'List-Unsubscribe': '<https://paperswipe.co/unsubscribe>',
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        'X-Priority': '1',
        'Importance': 'high',
      },
      tags: [
        { name: 'category', value: emailData.category || 'transactional' },
        { name: 'environment', value: process.env.NODE_ENV || 'production' },
      ],
    });

    return {
      success: true,
      messageId: response.id,
    };
  } catch (error: any) {
    console.error('Resend API error:', error);
    return {
      success: false,
      error: error.message,
    };
  }
}
```

### Add Email Category Type

```typescript
export interface EmailData {
  to: string;
  subject: string;
  html: string;
  text?: string;
  userId?: string;
  category?: 'auth' | 'transactional' | 'marketing' | 'campaign';
}
```

## Monitor Deliverability

### Daily Checks (First 2 Weeks)

1. **Resend Dashboard** - Check:
   - Delivery rate (should be > 95%)
   - Bounce rate (should be < 2%)
   - Complaint rate (should be < 0.1%)
   - Open rate (for campaign emails)

2. **Google Postmaster Tools**
   - Sign up at: https://postmaster.google.com
   - Add `paperswipe.co` domain
   - Monitor IP reputation and spam rate

3. **Microsoft SNDS**
   - Register at: https://postmaster.live.com/snds/
   - Monitor Outlook/Hotmail reputation

### Key Metrics to Watch

```
✅ Good:
- Delivery rate > 95%
- Bounce rate < 2%
- Complaint rate < 0.1%
- Open rate > 20% (for campaigns)

🚨 Bad:
- Delivery rate < 90%
- Bounce rate > 5%
- Complaint rate > 0.3%
- Open rate < 10%
```

## Realistic Expectations

### Gmail
- **Week 1:** Likely spam folder, but emails arrive
- **Week 2:** Mix of inbox/spam
- **Week 3-4:** Mostly inbox if metrics are good

### Outlook/Hotmail
- **Week 1-2:** May block completely
- **Week 3-4:** Spam folder
- **Week 5-6:** Inbox if reputation is established

### Other Providers (Yahoo, ProtonMail, etc.)
- Usually follow Gmail's lead
- Slightly more forgiving than Outlook

## Emergency Fallback: Use Supabase Default Email

If you need immediate 100% deliverability for auth emails:

1. Go to Supabase Dashboard → Settings → Auth → SMTP Settings
2. **Delete/clear all SMTP fields**
3. Save

This makes Supabase use `noreply@mail.app.supabase.io` which has perfect deliverability.

**You can still use your domain for campaign emails via Resend** - just auth emails would come from Supabase.

## Testing Checklist

Before considering this "fixed":

- [ ] DMARC policy changed to `p=none`
- [ ] Email template updated in Supabase
- [ ] Headers added to Resend client
- [ ] Mail-tester score is 8+/10
- [ ] Test email received in Gmail (check spam if needed)
- [ ] Test email received in Outlook/Hotmail
- [ ] Test email received in Yahoo
- [ ] Mark test emails as "Not Spam" in each provider
- [ ] Send 10-20 test emails per day for first week
- [ ] Monitor Resend dashboard for bounces/complaints

## Long-term Strategy

### Month 1: Establish Baseline
- Use Supabase for auth emails
- Use Resend for campaign emails only
- Build reputation with campaigns
- Monitor metrics daily

### Month 2: Gradual Migration
- Switch auth emails to your domain
- Continue campaign emails
- Monitor closely for first week
- Be ready to switch back if issues

### Month 3+: Full Production
- All emails from your domain
- Established reputation
- High deliverability across all providers
- Monitor weekly instead of daily

## Current Priority

**Do these RIGHT NOW (30 minutes total):**

1. Change DMARC from `p=quarantine` to `p=none`
2. Update email subject line in Supabase to be more descriptive
3. Test with mail-tester.com
4. Send 5 test emails to your own Gmail/Outlook accounts
5. Mark them as "Not Spam" if needed

**This week:**
- Send 10-20 emails per day
- All to accounts you control or active users
- Monitor Resend dashboard

**Next 2-4 weeks:**
- Gradually increase volume
- Monitor metrics daily
- Adjust strategy based on results

The key insight: **This is a time problem, not a technical problem.** Your DNS is perfect, your template is professional, you just need to build trust over time.
