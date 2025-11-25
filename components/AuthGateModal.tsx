'use client';

import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { createClient } from '@/lib/supabase/client';
import { useToast } from '@/components/ui/toast';
import { Mail } from 'lucide-react';

interface AuthGateModalProps {
  open: boolean;
  onClose: () => void;
}

export default function AuthGateModal({ open, onClose }: AuthGateModalProps) {
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  // const [azureLoading, setAzureLoading] = useState(false); // Commented out - Microsoft login disabled
  const [emailSent, setEmailSent] = useState(false);
  const [showOtpInput, setShowOtpInput] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);
  const { showToast } = useToast();

  // Reset state when modal closes
  const handleClose = () => {
    setEmail('');
    setOtp('');
    setEmailSent(false);
    setShowOtpInput(false);
    setResendTimer(0);
    onClose();
  };

  // Start countdown timer for resend button
  const startResendTimer = () => {
    setResendTimer(60);
    const interval = setInterval(() => {
      setResendTimer((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const handleSendEmail = async () => {
    if (!email) return;

    setLoading(true);
    try {
      const supabase = createClient();
      const appUrl = process.env.NEXT_PUBLIC_APP_URL || window.location.origin;
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: `${appUrl}/deck${window.location.search}`,
          shouldCreateUser: true,
        },
      });

      if (error) {
        showToast({ message: error.message, type: 'error' });
      } else {
        setEmailSent(true);
        startResendTimer();
        showToast({ message: 'Check your email for sign-in options', type: 'success' });
      }
    } catch (error) {
      console.error('Error sending email:', error);
      showToast({ message: 'Failed to send email', type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!email || !otp) return;

    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.verifyOtp({
        email,
        token: otp,
        type: 'email',
      });

      if (error) {
        showToast({ message: 'Invalid or expired code. Please try again.', type: 'error' });
      } else {
        showToast({ message: 'Successfully signed in!', type: 'success' });

        // Trigger slate generation in background for new users
        // Don't await - let it run while user navigates
        if (data.user) {
          fetch('/api/slates/generate', { method: 'POST' }).catch(err => {
            console.error('Failed to trigger slate generation:', err);
          });
        }

        handleClose();
        // Redirect to deck
        window.location.href = '/deck';
      }
    } catch (error) {
      console.error('Error verifying OTP:', error);
      showToast({ message: 'Failed to verify code', type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleResendEmail = () => {
    setOtp('');
    handleSendEmail();
  };

  const handleGoogleLogin = async () => {
    setGoogleLoading(true);
    try {
      const supabase = createClient();
      const appUrl = process.env.NEXT_PUBLIC_APP_URL || window.location.origin;

      // IMPORTANT: Before this works, you need to:
      // 1. Go to your Supabase Dashboard → Authentication → Providers
      // 2. Enable Google OAuth provider
      // 3. Add your Google OAuth credentials (Client ID & Secret from Google Cloud Console)
      // 4. Add authorized redirect URL: {your-supabase-url}/auth/v1/callback

      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${appUrl}/deck${window.location.search}`,
        },
      });

      if (error) {
        showToast({ message: error.message, type: 'error' });
        setGoogleLoading(false);
      }
      // Don't reset loading here - user will be redirected to Google
    } catch (error) {
      console.error('Error with Google login:', error);
      showToast({ message: 'Failed to initiate Google login', type: 'error' });
      setGoogleLoading(false);
    }
  };

  // Microsoft/Azure login commented out for now
  // const handleAzureLogin = async () => {
  //   setAzureLoading(true);
  //   try {
  //     const supabase = createClient();
  //     const appUrl = process.env.NEXT_PUBLIC_APP_URL || window.location.origin;

  //     // IMPORTANT: Before this works, you need to:
  //     // 1. Go to your Supabase Dashboard → Authentication → Providers
  //     // 2. Enable Azure OAuth provider
  //     // 3. Set up Azure AD app registration in Azure Portal:
  //     //    - Go to Azure Portal → Azure Active Directory → App registrations
  //     //    - Create a new registration or use existing
  //     //    - Add redirect URI: {your-supabase-url}/auth/v1/callback
  //     //    - Copy Application (client) ID and create a client secret
  //     // 4. In Supabase, add Azure credentials (Client ID, Client Secret, and Azure AD URL)

  //     const { error } = await supabase.auth.signInWithOAuth({
  //       provider: 'azure',
  //       options: {
  //         redirectTo: `${appUrl}/deck${window.location.search}`,
  //         scopes: 'email',
  //       },
  //     });

  //     if (error) {
  //       showToast({ message: error.message, type: 'error' });
  //       setAzureLoading(false);
  //     }
  //     // Don't reset loading here - user will be redirected to Azure
  //   } catch (error) {
  //     console.error('Error with Azure login:', error);
  //     showToast({ message: 'Failed to initiate Azure login', type: 'error' });
  //     setAzureLoading(false);
  //   }
  // };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-xl font-semibold">We're Glad You Want to Join!</DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            {emailSent && !showOtpInput
              ? 'Check your email for sign-in options. You can use the 6-digit code below or click the magic link.'
              : showOtpInput
              ? 'Enter the 6-digit code from your email'
              : 'Sign in to save your preferences and track your reading. At PaperSwipe we simplify the login process with passwordless logins!'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          {/* Email Input (shown initially) */}
          {!emailSent && (
            <>
              {/* Google Login Button */}
              <Button
                onClick={handleGoogleLogin}
                disabled={googleLoading || loading}
                variant="outline"
                className="w-full h-11 border-2 hover:bg-accent"
              >
                {googleLoading ? (
                  'Redirecting to Google...'
                ) : (
                  <>
                    <svg className="w-5 h-5 mr-2" viewBox="0 0 24 24">
                      <path
                        fill="currentColor"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="currentColor"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="currentColor"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                      />
                      <path
                        fill="currentColor"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                      />
                    </svg>
                    Continue with Google
                  </>
                )}
              </Button>

              {/* Azure AD Login Button - Commented out for now */}
              {/* <Button
                onClick={handleAzureLogin}
                disabled={azureLoading || loading || googleLoading}
                variant="outline"
                className="w-full h-11 border-2 hover:bg-accent"
              >
                {azureLoading ? (
                  'Redirecting to Microsoft...'
                ) : (
                  <>
                    <svg className="w-5 h-5 mr-2" viewBox="0 0 23 23" fill="none">
                      <rect width="11" height="11" fill="#F25022"/>
                      <rect x="12" width="11" height="11" fill="#7FBA00"/>
                      <rect y="12" width="11" height="11" fill="#00A4EF"/>
                      <rect x="12" y="12" width="11" height="11" fill="#FFB900"/>
                    </svg>
                    Continue with Microsoft
                  </>
                )}
              </Button> */}

              {/* Separator */}
              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <span className="w-full border-t" />
                </div>
                <div className="relative flex justify-center text-xs uppercase">
                  <span className="bg-background px-2 text-muted-foreground">
                    Or continue with email
                  </span>
                </div>
              </div>

              {/* Email Input */}
              <div className="space-y-2">
                <label htmlFor="email" className="text-sm font-medium">
                  Email address
                </label>
                <Input
                  id="email"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      handleSendEmail();
                    }
                  }}
                  className="h-11"
                />
              </div>

              <Button
                onClick={handleSendEmail}
                disabled={loading || !email || googleLoading}
                className="w-full h-11"
              >
                {loading ? 'Sending...' : 'Continue with Email'}
              </Button>

              <p className="text-xs text-center text-muted-foreground">
                We'll email you both a 6-digit code and a magic link for easy sign-in
              </p>
            </>
          )}

          {/* Email Sent - Show Options */}
          {emailSent && !showOtpInput && (
            <>
              <div className="text-center py-4">
                <div className="mx-auto w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center mb-3">
                  <Mail className="h-6 w-6 text-primary" />
                </div>
                <p className="text-sm text-muted-foreground mb-1">
                  Email sent to
                </p>
                <p className="font-medium mb-4">{email}</p>
                <p className="text-sm text-muted-foreground">
                  Your email contains both a 6-digit code and a magic link. Use whichever you prefer!
                </p>
              </div>

              <div className="space-y-2">
                <Button
                  onClick={() => setShowOtpInput(true)}
                  className="w-full h-11"
                >
                  I have the code
                </Button>
                <Button onClick={handleClose} variant="outline" className="w-full">
                  I'll click the link
                </Button>
                <button
                  onClick={() => {
                    setEmailSent(false);
                    setEmail('');
                  }}
                  className="w-full text-sm text-muted-foreground hover:text-foreground transition-colors pt-2"
                >
                  Use a different email
                </button>
              </div>

              <p className="text-xs text-center text-muted-foreground">
                Didn't receive the email? Check your spam folder.
              </p>
            </>
          )}

          {/* OTP Verification Input */}
          {showOtpInput && (
            <>
              <div className="space-y-2">
                <label htmlFor="otp" className="text-sm font-medium">
                  Verification code
                </label>
                <Input
                  id="otp"
                  type="text"
                  placeholder="000000"
                  value={otp}
                  onChange={(e) => {
                    const value = e.target.value.replace(/\D/g, '').slice(0, 6);
                    setOtp(value);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && otp.length === 6) {
                      handleVerifyOtp();
                    }
                  }}
                  className="h-11 text-center text-2xl tracking-widest font-mono"
                  maxLength={6}
                  autoFocus
                />
                <p className="text-xs text-muted-foreground text-center">
                  Code sent to <span className="font-medium">{email}</span>
                </p>
              </div>

              <Button
                onClick={handleVerifyOtp}
                disabled={loading || otp.length !== 6}
                className="w-full h-11"
              >
                {loading ? 'Verifying...' : 'Verify and sign in'}
              </Button>

              <div className="flex items-center justify-between text-sm">
                <button
                  onClick={() => {
                    setShowOtpInput(false);
                    setOtp('');
                  }}
                  className="text-muted-foreground hover:text-foreground transition-colors"
                >
                  Back
                </button>
                <button
                  onClick={handleResendEmail}
                  disabled={resendTimer > 0 || loading}
                  className="text-primary hover:underline disabled:opacity-50 disabled:no-underline"
                >
                  {resendTimer > 0 ? `Resend in ${resendTimer}s` : 'Resend email'}
                </button>
              </div>

              <p className="text-xs text-center text-muted-foreground">
                Or go back and click the magic link in your email instead.
              </p>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
