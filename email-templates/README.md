# PaperSwipe Email Templates

Professional, branded email templates for authentication flows.

## Files

- **otp-code.html** - 6-digit verification code email (for OTP authentication)
- **magic-link.html** - Magic link sign-in email (for passwordless authentication)

## How to Apply These Templates

### 1. Access Supabase Dashboard
1. Go to your Supabase project dashboard
2. Navigate to **Authentication → Email Templates**

### 2. Configure OTP Code Template
1. Select **"Confirm signup"** template
2. Copy the contents of `otp-code.html`
3. Paste into the template editor
4. Click **Save**

### 3. Configure Magic Link Template
1. Select **"Magic Link"** template
2. Copy the contents of `magic-link.html`
3. Paste into the template editor
4. Click **Save**

## Template Variables

These templates use Supabase's template variables:

- `{{ .Token }}` - The 6-digit OTP code
- `{{ .ConfirmationURL }}` - The magic link URL

**Important:** Do NOT modify these template variables or the authentication will break.

## Design Features

### Brand Identity
- **Primary Color:** #3b82f6 (PaperSwipe Blue)
- **Gradients:** Modern gradient backgrounds for premium feel
- **Typography:** System fonts for maximum compatibility
- **Logo:** PaperSwipe branding with "PS" monogram

### Professional Elements
- Responsive design (works on all devices)
- Table-based layout (compatible with all email clients)
- Security warnings and best practices
- Clear CTAs with fallback options
- Footer with legal links

### Email Client Compatibility
✅ Gmail
✅ Outlook
✅ Apple Mail
✅ Yahoo Mail
✅ Mobile devices
✅ Dark mode support

## Customization

### Changing Colors
Replace these hex values throughout the templates:
- `#3b82f6` - Primary blue
- `#2563eb` - Darker blue (gradients)
- `#f8fafc` - Light background

### Updating Links
Update these URLs in the templates:
- `https://paperswipe.com` - Main website
- `https://paperswipe.com/privacy` - Privacy policy

## Testing

After applying templates to Supabase:

1. Test OTP flow:
   - Go to your app
   - Click "6-Digit Code"
   - Enter your email
   - Check your inbox for the code email

2. Test Magic Link flow:
   - Go to your app
   - Click "Email Link"
   - Enter your email
   - Check your inbox for the magic link email

## Troubleshooting

### Not receiving emails?
- Check spam/junk folder
- Verify email template is saved in Supabase
- Check Supabase email settings are configured

### Receiving wrong template type?
- Make sure you're editing the correct template in Supabase:
  - "Confirm signup" → Use otp-code.html
  - "Magic Link" → Use magic-link.html

### Template variables not working?
- Ensure `{{ .Token }}` and `{{ .ConfirmationURL }}` are exactly as written
- Do not add spaces inside the curly braces

## Support

For Supabase-specific email configuration:
- [Supabase Email Templates Docs](https://supabase.com/docs/guides/auth/auth-email-templates)

For template issues:
- Check this README
- Verify template syntax in Supabase dashboard
