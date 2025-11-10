# Authentication Debugging Guide

## Issue: Cannot Create New User

### Possible Causes & Solutions

#### 1. Supabase Email Provider Not Configured

**Check in Supabase Dashboard:**
1. Go to: Authentication → Providers
2. Ensure **Email** provider is **ENABLED**
3. Check these settings:
   - ✅ Enable Email provider
   - ✅ Confirm email (if enabled, users must verify email)
   - ✅ Enable signup (must be ON to allow new users)

**Common Issue:** If "Enable signup" is disabled, existing users can sign in but new users cannot register.

---

#### 2. Site URL Misconfiguration

**Check in Supabase Dashboard:**
1. Go to: Authentication → URL Configuration
2. **Site URL** must match your deployment URL:
   - For production: `https://tinderarxiv-97shq73vz-wojak27s-projects.vercel.app`
   - For local dev: `http://localhost:3000`

**Common Issue:** If Site URL is wrong, redirect after email verification fails.

---

#### 3. Email Rate Limiting

**Symptoms:**
- Error message about "Email rate limit exceeded"
- Can't send verification emails

**Solution:**
- Wait 60 seconds between requests
- Check Supabase logs for rate limit errors

---

#### 4. Email Delivery Issues

**Check in Supabase Dashboard:**
1. Go to: Authentication → Email Templates
2. Check if email templates are properly configured
3. Test email delivery

**Common Issues:**
- Email goes to spam folder
- Email provider (like Gmail) blocks the email
- Supabase free tier email limits reached

---

#### 5. CORS / Redirect URL Issues

**Check in Supabase Dashboard:**
1. Go to: Authentication → URL Configuration
2. **Redirect URLs** should include:
   ```
   http://localhost:3000/**
   https://tinderarxiv-97shq73vz-wojak27s-projects.vercel.app/**
   https://*.vercel.app/**
   ```

**Common Issue:** If redirect URLs don't match, authentication callback fails.

---

## Debugging Steps

### Step 1: Check Browser Console

Open browser DevTools (F12) and look for errors when trying to sign up:

**Look for:**
- Supabase API errors
- CORS errors
- Network request failures
- JavaScript errors in console

### Step 2: Check Network Tab

1. Open DevTools → Network tab
2. Try to create a user
3. Look for the request to Supabase auth endpoint
4. Check the **response status** and **error message**

**Common responses:**
- `400 Bad Request` - Invalid email or configuration issue
- `422 Unprocessable Entity` - Signup disabled or email already exists
- `429 Too Many Requests` - Rate limiting
- `500 Internal Server Error` - Supabase configuration issue

### Step 3: Check Supabase Logs

1. Go to Supabase Dashboard → Logs
2. Select "Auth Logs"
3. Look for failed signup attempts
4. Check error messages

### Step 4: Test with Different Email Provider

Try signing up with:
- Gmail
- Outlook
- Temporary email service

Some email providers may block verification emails.

---

## Quick Fixes

### Fix 1: Enable Email Signup

If you see error: **"Signups not allowed"**

**Supabase Dashboard:**
1. Authentication → Providers → Email
2. Toggle ON: "Enable signup"
3. Save changes

### Fix 2: Disable Email Confirmation (Development Only)

If you can't receive verification emails during development:

**Supabase Dashboard:**
1. Authentication → Providers → Email
2. Toggle OFF: "Confirm email"
3. Save changes

**⚠️ Warning:** This allows unverified emails. Re-enable for production!

### Fix 3: Check Email Template

**Supabase Dashboard:**
1. Authentication → Email Templates → Confirm signup
2. Ensure template has `{{ .ConfirmationURL }}` or `{{ .Token }}`
3. Test by sending yourself a test email

### Fix 4: Verify Environment Variables

In your terminal:
```bash
# Check if env vars are loaded
echo $NEXT_PUBLIC_SUPABASE_URL
echo $NEXT_PUBLIC_SUPABASE_ANON_KEY

# Or check in browser console
console.log(process.env.NEXT_PUBLIC_SUPABASE_URL)
```

If they're undefined, restart your dev server.

---

## Test Authentication Flow

### Test OTP Flow (6-Digit Code)

1. Click "Sign in" button
2. Select "6-Digit Code" tab
3. Enter email: `test@example.com`
4. Click "Send verification code"
5. **Expected:** Toast notification "Verification code sent to your email"
6. **Check:** Email inbox for 6-digit code
7. Enter code
8. Click "Verify and sign in"
9. **Expected:** Redirect to `/deck`

### Test Magic Link Flow

1. Click "Sign in" button
2. Select "Email Link" tab
3. Enter email: `test@example.com`
4. Click "Send sign-in link"
5. **Expected:** Toast notification "Check your email for the sign-in link"
6. **Check:** Email inbox for magic link
7. Click link in email
8. **Expected:** Redirect to production domain `/deck`

---

## Common Error Messages

### "Invalid email"
**Cause:** Email format validation failed
**Solution:** Use valid email format (e.g., user@domain.com)

### "Email rate limit exceeded"
**Cause:** Too many requests in short time
**Solution:** Wait 60 seconds, then try again

### "User already registered"
**Cause:** Email already exists in database
**Solution:** Use sign in instead of sign up, or use different email

### "Invalid or expired code"
**Cause:** OTP code wrong or older than 1 hour
**Solution:** Request new code

### "Failed to send verification code"
**Cause:** Supabase email service issue or configuration error
**Solution:** Check Supabase dashboard for email service status

---

## Production Deployment Checklist

Before deploying to production, verify:

- [ ] Supabase Site URL set to production URL
- [ ] Redirect URLs include production domain
- [ ] Email confirmation enabled (for security)
- [ ] Email templates customized (professional branding)
- [ ] SMTP configured (optional, for custom email domain)
- [ ] Rate limiting configured appropriately
- [ ] Vercel environment variable `NEXT_PUBLIC_APP_URL` set

---

## Getting More Help

1. **Check browser console errors** - Most specific error information
2. **Check Supabase logs** - Server-side errors and auth attempts
3. **Check network requests** - See exact API responses
4. **Test in incognito mode** - Rule out browser cache issues
5. **Try different email** - Rule out email-specific issues

## Supabase Dashboard Links

Quick access to configuration pages:

- Authentication Settings: `https://supabase.com/dashboard/project/YOUR_PROJECT/auth/providers`
- Email Templates: `https://supabase.com/dashboard/project/YOUR_PROJECT/auth/templates`
- URL Configuration: `https://supabase.com/dashboard/project/YOUR_PROJECT/auth/url-configuration`
- Auth Logs: `https://supabase.com/dashboard/project/YOUR_PROJECT/logs/auth-logs`

Replace `YOUR_PROJECT` with your actual Supabase project ID.
