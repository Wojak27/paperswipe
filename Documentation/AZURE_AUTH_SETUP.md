# Azure AD Authentication Setup Guide

This guide will help you set up Azure AD (Microsoft) authentication for PaperSwipe using Supabase.

## Prerequisites

- Access to Azure Portal (admin permissions required)
- Access to your Supabase Dashboard
- Your Supabase project URL

## Step 1: Create Azure AD App Registration

1. Go to [Azure Portal](https://portal.azure.com/)
2. Navigate to **Azure Active Directory** → **App registrations**
3. Click **New registration**
4. Fill in the details:
   - **Name**: PaperSwipe (or your preferred name)
   - **Supported account types**: Choose one of:
     - "Accounts in this organizational directory only" (Single tenant - for organization-only access)
     - "Accounts in any organizational directory" (Multi-tenant - recommended for wider access)
     - "Accounts in any organizational directory and personal Microsoft accounts" (if you want to support personal Microsoft accounts)
   - **Redirect URI**: Leave blank for now (we'll add this later)
5. Click **Register**

## Step 2: Configure Redirect URI

1. After registration, go to **Authentication** in the left sidebar
2. Click **Add a platform** → **Web**
3. Add your Supabase callback URL:
   ```
   https://<your-supabase-project-ref>.supabase.co/auth/v1/callback
   ```
   Replace `<your-supabase-project-ref>` with your actual Supabase project reference ID
4. Under **Implicit grant and hybrid flows**, check:
   - ✅ ID tokens (used for implicit and hybrid flows)
5. Click **Configure**

## Step 3: Get Client Credentials

1. In your Azure AD app registration, go to **Overview**
2. Copy the **Application (client) ID** - you'll need this for Supabase
3. Copy the **Directory (tenant) ID** - you'll need this too
4. Go to **Certificates & secrets** in the left sidebar
5. Click **New client secret**
6. Add a description (e.g., "Supabase Auth")
7. Choose an expiration period (recommend: 24 months)
8. Click **Add**
9. **IMPORTANT**: Copy the secret **Value** immediately - you won't be able to see it again!

## Step 4: Configure API Permissions (Optional but Recommended)

1. Go to **API permissions** in the left sidebar
2. You should see "Microsoft Graph" with "User.Read" permission already added
3. If you need email access, ensure the following permissions are granted:
   - Microsoft Graph → Delegated permissions → `email`
   - Microsoft Graph → Delegated permissions → `openid`
   - Microsoft Graph → Delegated permissions → `profile`
4. Click **Grant admin consent** if you have admin rights

## Step 5: Configure Supabase

1. Go to your [Supabase Dashboard](https://app.supabase.com/)
2. Select your project
3. Navigate to **Authentication** → **Providers**
4. Find **Azure** in the list and enable it
5. Fill in the configuration:
   - **Azure Tenant URL**:
     ```
     https://login.microsoftonline.com/<your-tenant-id>
     ```
     Replace `<your-tenant-id>` with your Directory (tenant) ID from Step 3
   - **Application (client) ID**: Paste the Client ID from Step 3
   - **Application (client) Secret**: Paste the Client Secret from Step 3
6. Click **Save**

## Step 6: Test the Integration

1. Go to your PaperSwipe application
2. Click on the login/sign-up button
3. You should now see the "Continue with Microsoft" button
4. Click it and verify that:
   - You're redirected to Microsoft login
   - You can sign in with your Microsoft account
   - You're redirected back to PaperSwipe
   - Your session is created successfully

## Troubleshooting

### Error: "AADSTS50011: The reply URL specified in the request does not match..."

**Solution**: Make sure the redirect URI in Azure exactly matches your Supabase callback URL:
```
https://<your-supabase-project-ref>.supabase.co/auth/v1/callback
```

### Error: "AADSTS700016: Application was not found in the directory"

**Solution**: Verify that:
- The Tenant ID in Supabase matches your Azure AD Directory ID
- The Application ID is correct
- You're using the correct Azure AD tenant

### Error: "Invalid client secret"

**Solution**:
- Make sure you copied the client secret **Value** (not the Secret ID)
- The secret might have expired - create a new one if needed
- Ensure there are no extra spaces when pasting into Supabase

### Users can't sign in

**Solution**:
- Check that the app registration's **Supported account types** matches your use case
- Verify API permissions are granted
- Check Supabase logs: Dashboard → Logs → Auth logs

## Security Best Practices

1. **Rotate secrets regularly**: Set client secret expiration and rotate before expiry
2. **Limit permissions**: Only request the minimum necessary API permissions
3. **Monitor sign-ins**: Use Azure AD sign-in logs to monitor authentication activity
4. **Use single tenant** if possible: Restricts access to your organization only

## Additional Configuration

### Custom Scopes

If you need additional user information, you can modify the scopes in the code:

```typescript
const { error } = await supabase.auth.signInWithOAuth({
  provider: 'azure',
  options: {
    redirectTo: `${appUrl}/deck${window.location.search}`,
    scopes: 'email profile openid', // Add more scopes as needed
  },
});
```

### Multi-tenant Support

For multi-tenant applications, use `common` instead of the tenant ID:

```
https://login.microsoftonline.com/common
```

This allows users from any Azure AD organization to sign in.

## Support

For more information, refer to:
- [Supabase Auth Documentation](https://supabase.com/docs/guides/auth)
- [Azure AD App Registration Guide](https://docs.microsoft.com/en-us/azure/active-directory/develop/quickstart-register-app)
- [Microsoft Identity Platform](https://docs.microsoft.com/en-us/azure/active-directory/develop/)

## Notes

- The Azure AD integration uses OpenID Connect (OIDC) protocol
- User emails from Azure AD will be used for account creation in Supabase
- First-time users will automatically create a new PaperSwipe account
- Existing users with matching emails will be linked to their accounts
