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
                disabled={loading || !email}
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
