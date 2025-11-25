# Email Deliverability Guide

## Current Problem

Emails from `paperswipe.co` are going to spam or not being delivered at all, especially to Outlook/Hotmail users.

## Root Causes

### 1. New Domain - Zero Reputation
- `paperswipe.co` has no sending history
- Email providers don't trust new domains
- Takes 4-8 weeks to build reputation

### 2. Outlook is Extremely Strict
- Microsoft blocks new domains aggressively
- Requires established sending patterns
- Even with perfect DNS, new domains get blocked

### 3. Authentication Emails Look Like Phishing
- Magic links trigger spam filters
- Generic "click here" messages are red flags
- No branded content or context

## Solutions

### Immediate Fix: Use Supabase's Built-in Email (Recommended)

**Pros:**
- Works immediately
- Established sending reputation
- High deliverability
- Free for auth emails

**Cons:**
- Limited to 3-4 auth emails per hour per user
- Can't customize sender domain
- Not suitable for marketing emails

**How to Enable:**

1. Go to Supabase Dashboard → Authentication → Email Templates
2. Remove custom SMTP settings (or leave blank)
3. Supabase will use their default email service
4. Emails come from: `noreply@mail.app.supabase.io`

**In Supabase Dashboard:**
- Settings → Auth → SMTP Settings
- **Clear/remove** all SMTP fields:
  - Host: (empty)
  - Port: (empty)
  - User: (empty)
  - Password: (empty)
  - Sender email: (empty)

This reverts to Supabase's default email service which has excellent deliverability.

### Medium-term Fix: Warm Up Your Domain (2-4 Weeks)

If you want to use your own domain for auth emails, you need to warm it up:

**Week 1: Low Volume**
- Send 10-20 emails per day
- Only to engaged users who expect emails
- High open rates and low complaints

**Week 2: Gradual Increase**
- 50-100 emails per day
- Monitor bounce rates and spam complaints
- Keep engagement high

**Week 3-4: Ramp Up**
- 200-500 emails per day
- Continue monitoring metrics
- By week 4, most providers will trust your domain

**Best Practices During Warmup:**
1. Start with Gmail (most forgiving)
2. Wait until Gmail works before trying Outlook
3. Send transactional emails first (receipts, confirmations)
4. Avoid marketing emails during warmup
5. Monitor Resend dashboard for bounces/complaints

### Long-term Fix: Dual Email Strategy

**For Authentication Emails:**
- Use Supabase's built-in email service
- High deliverability, instant setup
- Free and reliable

**For Marketing/Campaign Emails:**
- Use your own domain (`paperswipe.co`) via Resend
- Better branding
- More control over content
- After proper warmup period

## Additional Improvements

### 1. Improve Email Content

Make magic link emails more trustworthy:

```typescript
// In Supabase Email Templates
Subject: Your PaperSwipe Login Link

Hi there,

You requested a login link for your PaperSwipe account.

Click here to sign in:
{{ .ConfirmationURL }}

This link expires in 1 hour.

If you didn't request this, you can safely ignore this email.

Best,
The PaperSwipe Team
https://paperswipe.co
```

### 2. Add Email Warmup Service

Consider using a service like:
- **Warmup Inbox** (warmupinbox.com)
- **Mailreach** (mailreach.co)
- **GMass** (gmass.co/warmup)

These gradually send emails to seed accounts to build reputation.

### 3. DMARC Policy Adjustment

Your current DMARC policy is strict (`p=quarantine`). For new domains, consider:

```
v=DMARC1; p=none; rua=mailto:25f8c5e6@mxtoolbox.dmarc-report.com
```

Change `p=quarantine` to `p=none` for the first 2-4 weeks while building reputation. This tells email providers to monitor but not block.

**Update in Porkbun:**
- Edit `_dmarc.paperswipe.co` TXT record
- Change to: `v=DMARC1; p=none; rua=mailto:25f8c5e6@mxtoolbox.dmarc-report.com; ruf=mailto:25f8c5e6@forensics.dmarc-report.com; fo=1`

### 4. Monitor Email Reputation

**Tools to Check:**
- https://www.mail-tester.com - Overall email score
- https://mxtoolbox.com/SuperTool.aspx - DNS and blacklist check
- https://postmaster.google.com - Gmail-specific reputation
- https://sendersupport.olc.protection.outlook.com - Outlook sender info

**What to Monitor:**
- Bounce rate (should be < 2%)
- Complaint rate (should be < 0.1%)
- Open rate (aim for > 20% for transactional emails)
- Time to inbox (should be < 5 seconds)

## Current DNS Records Status

✅ All authentication records are correct:

```
SPF:   v=spf1 include:_spf.porkbun.com ~all
DKIM:  resend._domainkey.paperswipe.co → p=MIGfMA0GCSqGSIb...
DMARC: v=DMARC1; p=quarantine; rua=...
```

The problem is **not** DNS configuration - it's domain reputation.

## Recommended Approach

### Phase 1: Today (Use Supabase Email)
1. Remove custom SMTP from Supabase settings
2. Let Supabase handle auth emails
3. Users can sign up immediately with high deliverability

### Phase 2: Next 4 Weeks (Warm Up Your Domain)
1. Start sending campaign emails at low volume
2. Use Resend for weekly paper recommendations
3. Monitor deliverability metrics
4. Gradually increase volume

### Phase 3: After 4 Weeks (Full Custom Email)
1. Switch auth emails back to your domain
2. Test deliverability to all major providers
3. Monitor and adjust as needed

## Testing Deliverability

### Test with Mail-Tester

1. Create a test account with your temp email from mail-tester.com
2. Send magic link email
3. Check score (aim for 8-10/10)
4. Fix any issues it identifies

### Test Across Providers

Send test emails to:
- ✅ Gmail (usually most forgiving)
- ⚠️ Outlook/Hotmail (strictest)
- Yahoo Mail
- ProtonMail
- Custom domains

### Check Spam Folder Placement

For each provider:
1. Check if email arrives in inbox vs spam
2. Mark as "Not Spam" to train filters
3. Add `noreply@paperswipe.co` to contacts
4. Repeat over several days

## Why Outlook is Particularly Difficult

Microsoft uses:
- **SmartScreen Filter** - Reputation-based blocking
- **IP Reputation** - Shared IP pools get penalized
- **Content Analysis** - Aggressive link scanning
- **User Behavior** - If users mark as spam, entire domain suffers

**Outlook-Specific Tips:**
1. Use Microsoft SNDS (Smart Network Data Services) to monitor reputation
2. Register at https://postmaster.live.com/snds/
3. Follow Microsoft's sender guidelines
4. Consider getting a dedicated IP (expensive, requires high volume)

## Summary

**Immediate Action:** Remove custom SMTP from Supabase, use their default service

**Short-term:** Warm up your domain with campaign emails over 4 weeks

**Long-term:** Use your domain for all emails once reputation is established

The DNS configuration is perfect - this is purely a reputation and trust issue that time and gradual sending will fix.
