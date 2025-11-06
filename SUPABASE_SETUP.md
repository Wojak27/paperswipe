# Supabase Configuration Guide

This guide covers the manual configuration steps required in the Supabase Dashboard to enable authentication and email functionality for PaperSwipe.

## Table of Contents

1. [Authentication Configuration](#authentication-configuration)
2. [Email Template Customization](#email-template-customization)
3. [Vercel Environment Variables](#vercel-environment-variables)

---

## Authentication Configuration

### 1. Configure Site URL and Redirect URLs

**Location:** Supabase Dashboard → Authentication → URL Configuration

#### Site URL
Set the Site URL to your production domain:
```
https://paperswipe.com
```
OR if using Vercel:
```
https://your-project-name.vercel.app
```

**Important:** This is the base URL where users will be redirected after authentication.

#### Redirect URLs
Add the following redirect URLs to allow authentication from multiple environments:

```
http://localhost:3000/**
http://localhost:3000/deck
https://paperswipe.com/**
https://paperswipe.com/deck
https://*.vercel.app/**
```

**Why we need these:**
- `localhost:3000/**` - Local development
- Production domain URLs - Production environment
- `*.vercel.app/**` - Preview deployments on Vercel

### 2. Enable Email Provider

**Location:** Supabase Dashboard → Authentication → Providers

1. Find the **Email** provider
2. Ensure it is **Enabled**
3. Check these settings:
   - ✅ Enable Email provider
   - ✅ Confirm email (recommended for production)
   - ⚙️ Email OTP expiration: 3600 seconds (1 hour, default)

---

## Email Template Customization

**Location:** Supabase Dashboard → Authentication → Email Templates

PaperSwipe uses two types of authentication emails:

### 1. Magic Link Email Template

**Template Name:** "Magic Link"

#### Recommended Subject Line:
```
Sign in to PaperSwipe
```

#### Professional HTML Template:

```html
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Sign in to PaperSwipe</title>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f9fafb;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f9fafb; padding: 40px 20px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width: 600px; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);">

          <!-- Header -->
          <tr>
            <td style="padding: 40px 40px 30px; text-align: center; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);">
              <h1 style="margin: 0; color: #ffffff; font-size: 28px; font-weight: 600;">PaperSwipe</h1>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding: 40px;">
              <h2 style="margin: 0 0 16px; color: #111827; font-size: 24px; font-weight: 600;">Sign in to your account</h2>

              <p style="margin: 0 0 24px; color: #6b7280; font-size: 16px; line-height: 24px;">
                Click the button below to securely sign in to PaperSwipe. This link will expire in 1 hour.
              </p>

              <!-- CTA Button -->
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="center" style="padding: 20px 0;">
                    <a href="{{ .ConfirmationURL }}"
                       style="display: inline-block; padding: 14px 32px; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: #ffffff; text-decoration: none; border-radius: 6px; font-size: 16px; font-weight: 600; box-shadow: 0 2px 4px rgba(102, 126, 234, 0.4);">
                      Sign in to PaperSwipe
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin: 24px 0 0; color: #9ca3af; font-size: 14px; line-height: 20px;">
                If you didn't request this email, you can safely ignore it. The link will expire automatically.
              </p>

              <!-- Alternative link -->
              <div style="margin-top: 24px; padding-top: 24px; border-top: 1px solid #e5e7eb;">
                <p style="margin: 0 0 8px; color: #6b7280; font-size: 13px;">
                  Button not working? Copy and paste this link into your browser:
                </p>
                <p style="margin: 0; word-break: break-all; color: #667eea; font-size: 12px;">
                  {{ .ConfirmationURL }}
                </p>
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding: 30px 40px; background-color: #f9fafb; text-align: center; border-top: 1px solid #e5e7eb;">
              <p style="margin: 0; color: #9ca3af; font-size: 13px; line-height: 20px;">
                This email was sent by PaperSwipe<br>
                Discover and organize research papers effortlessly
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
```

---

### 2. OTP (6-Digit Code) Email Template

**Template Name:** "Email OTP" or "Confirm Signup"

#### Recommended Subject Line:
```
Your PaperSwipe verification code
```

#### Professional HTML Template:

```html
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Your PaperSwipe Verification Code</title>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f9fafb;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f9fafb; padding: 40px 20px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width: 600px; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);">

          <!-- Header -->
          <tr>
            <td style="padding: 40px 40px 30px; text-align: center; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);">
              <h1 style="margin: 0; color: #ffffff; font-size: 28px; font-weight: 600;">PaperSwipe</h1>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding: 40px;">
              <h2 style="margin: 0 0 16px; color: #111827; font-size: 24px; font-weight: 600;">Verification Code</h2>

              <p style="margin: 0 0 24px; color: #6b7280; font-size: 16px; line-height: 24px;">
                Enter this code to sign in to your PaperSwipe account:
              </p>

              <!-- OTP Code Display -->
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="center" style="padding: 20px 0;">
                    <div style="display: inline-block; padding: 20px 40px; background: linear-gradient(135deg, #f3f4f6 0%, #e5e7eb 100%); border-radius: 8px; border: 2px solid #d1d5db;">
                      <span style="font-family: 'Courier New', monospace; font-size: 36px; font-weight: 700; letter-spacing: 8px; color: #111827;">
                        {{ .Token }}
                      </span>
                    </div>
                  </td>
                </tr>
              </table>

              <p style="margin: 24px 0 0; color: #9ca3af; font-size: 14px; line-height: 20px; text-align: center;">
                This code expires in <strong style="color: #6b7280;">1 hour</strong>
              </p>

              <div style="margin-top: 24px; padding: 16px; background-color: #fef3c7; border-left: 4px solid #f59e0b; border-radius: 4px;">
                <p style="margin: 0; color: #92400e; font-size: 14px; line-height: 20px;">
                  <strong>Security tip:</strong> Never share this code with anyone. PaperSwipe will never ask you for this code.
                </p>
              </div>

              <p style="margin: 24px 0 0; color: #9ca3af; font-size: 14px; line-height: 20px;">
                If you didn't request this code, you can safely ignore this email.
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding: 30px 40px; background-color: #f9fafb; text-align: center; border-top: 1px solid #e5e7eb;">
              <p style="margin: 0; color: #9ca3af; font-size: 13px; line-height: 20px;">
                This email was sent by PaperSwipe<br>
                Discover and organize research papers effortlessly
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
```

---

### Email Best Practices Implemented

✅ **Professional Design**
- Clean, modern design with consistent branding
- Gradient header matching PaperSwipe theme
- Mobile-responsive layout

✅ **Clear Call-to-Action**
- Large, prominent button for magic links
- High-contrast code display for OTP
- Alternative text link for accessibility

✅ **Security Messaging**
- Expiration time clearly stated
- Warning about not sharing codes
- Reassurance for non-requesters

✅ **Accessibility**
- Plain text alternative provided
- High color contrast
- Semantic HTML structure

✅ **Deliverability**
- No images (better for spam filters)
- Inline CSS (better email client support)
- Clear sender identification

---

### Template Variables Available

Supabase provides these variables for email templates:

| Variable | Description | Use Case |
|----------|-------------|----------|
| `{{ .ConfirmationURL }}` | Full magic link URL | Magic link emails |
| `{{ .Token }}` | 6-digit OTP code | OTP verification emails |
| `{{ .Email }}` | User's email address | Personalization |
| `{{ .SiteURL }}` | Your configured site URL | Footer links |

---

## Vercel Environment Variables

**Location:** Vercel Dashboard → Your Project → Settings → Environment Variables

Add the following environment variable for all environments (Production, Preview, Development):

### Required Variable

| Key | Value | Description |
|-----|-------|-------------|
| `NEXT_PUBLIC_APP_URL` | `https://paperswipe.com` | Production URL for auth redirects |

**For Vercel System Environment:**
```
NEXT_PUBLIC_APP_URL=https://paperswipe.com
```

**Important Notes:**
- Use your actual production domain
- Include `https://` protocol
- No trailing slash
- Apply to all environments or use different values per environment

### Existing Variables (Verify These Exist)

Make sure these are also configured:

| Key | Where to Find Value |
|-----|---------------------|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase Dashboard → Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase Dashboard → Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase Dashboard → Settings → API (Service role key) |

---

## Testing Authentication

### Test Magic Link Flow

1. Go to your production site
2. Click "Sign in"
3. Select "Email Link" method
4. Enter your email
5. Check your inbox for the magic link email
6. Click the link
7. Verify you're redirected to `/deck` on production domain

### Test OTP Flow

1. Go to your production site
2. Click "Sign in"
3. Select "6-Digit Code" method (default)
4. Enter your email
5. Check your inbox for the OTP code
6. Enter the 6-digit code
7. Verify you're signed in and redirected to `/deck`

---

## Removing Supabase Branding

**Current Limitation:** The free tier includes Supabase branding in emails ("Sent by Supabase").

**To Remove Branding:**
1. Upgrade to Supabase Pro tier ($25/month)
2. Go to Authentication → Email Templates
3. Edit templates to remove Supabase references
4. Configure custom SMTP (optional, for complete control)

**Alternative:** Accept minimal branding in footer for free tier

---

## Troubleshooting

### Issue: Users redirected to localhost

**Solution:**
1. Verify Site URL in Supabase is set to production domain
2. Check `NEXT_PUBLIC_APP_URL` in Vercel environment variables
3. Redeploy after changing environment variables

### Issue: Magic links not working

**Solution:**
1. Check redirect URLs include your domain with `**` wildcard
2. Verify email template has correct `{{ .ConfirmationURL }}` variable
3. Check link hasn't expired (1 hour default)

### Issue: OTP codes not arriving

**Solution:**
1. Check spam/junk folder
2. Verify Email provider is enabled in Supabase
3. Check Supabase logs for email delivery errors
4. Verify SMTP settings if using custom SMTP

### Issue: Emails look broken

**Solution:**
1. Use inline CSS (no external stylesheets)
2. Avoid images if possible (use text/emoji)
3. Test in multiple email clients
4. Use table-based layout for better compatibility

---

## Security Checklist

- [ ] Site URL configured to production domain
- [ ] Redirect URLs limited to trusted domains
- [ ] Email confirmation enabled (for production)
- [ ] OTP expiration set to reasonable time (1 hour recommended)
- [ ] Email templates don't expose sensitive information
- [ ] HTTPS enforced on all domains
- [ ] Environment variables secured in Vercel

---

## Additional Resources

- [Supabase Auth Documentation](https://supabase.com/docs/guides/auth)
- [Email Templates Guide](https://supabase.com/docs/guides/auth/auth-email-templates)
- [Vercel Environment Variables](https://vercel.com/docs/concepts/projects/environment-variables)

---

**Last Updated:** November 2025
