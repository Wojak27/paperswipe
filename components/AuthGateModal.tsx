'use client';

import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { createClient } from '@/lib/supabase/client';
import { useToast } from '@/components/ui/toast';
import { Mail, Hash } from 'lucide-react';

interface AuthGateModalProps {
  open: boolean;
  onClose: () => void;
}

type AuthMode = 'magic' | 'otp';

export default function AuthGateModal({ open, onClose }: AuthGateModalProps) {
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>('otp');
  const [otpSent, setOtpSent] = useState(false);
  const [magicLinkSent, setMagicLinkSent] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);
  const { showToast } = useToast();

  // Reset state when modal closes
  const handleClose = () => {
    setEmail('');
    setOtp('');
    setOtpSent(false);
    setMagicLinkSent(false);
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

  const handleSendOtp = async () => {
    if (!email) return;

    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          shouldCreateUser: true,
        },
      });

      if (error) {
        showToast({ message: error.message, type: 'error' });
      } else {
        setOtpSent(true);
        startResendTimer();
        showToast({ message: 'Verification code sent to your email', type: 'success' });
      }
    } catch (error) {
      console.error('Error sending OTP:', error);
      showToast({ message: 'Failed to send verification code', type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!email || !otp) return;

    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.verifyOtp({
        email,
        token: otp,
        type: 'email',
      });

      if (error) {
        showToast({ message: 'Invalid or expired code. Please try again.', type: 'error' });
      } else {
        showToast({ message: 'Successfully signed in!', type: 'success' });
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

  const handleSendMagicLink = async () => {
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
        setMagicLinkSent(true);
        showToast({ message: 'Check your email for the sign-in link', type: 'success' });
      }
    } catch (error) {
      console.error('Error sending magic link:', error);
      showToast({ message: 'Failed to send sign-in link', type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = () => {
    setOtp('');
    handleSendOtp();
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-xl font-semibold">Welcome to PaperSwipe</DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            {otpSent
              ? 'Enter the 6-digit code sent to your email'
              : magicLinkSent
              ? 'Check your inbox and click the link to sign in'
              : 'Sign in to save your preferences and track your reading'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          {/* Auth Mode Toggle */}
          {!otpSent && !magicLinkSent && (
            <div className="flex gap-2 p-1 bg-muted rounded-lg">
              <button
                onClick={() => setAuthMode('otp')}
                className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-md text-sm font-medium transition-all ${
                  authMode === 'otp'
                    ? 'bg-background shadow-sm text-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Hash className="h-4 w-4" />
                6-Digit Code
              </button>
              <button
                onClick={() => setAuthMode('magic')}
                className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-md text-sm font-medium transition-all ${
                  authMode === 'magic'
                    ? 'bg-background shadow-sm text-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Mail className="h-4 w-4" />
                Email Link
              </button>
            </div>
          )}

          {/* Email Input (shown initially for both modes) */}
          {!otpSent && !magicLinkSent && (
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
                      authMode === 'otp' ? handleSendOtp() : handleSendMagicLink();
                    }
                  }}
                  className="h-11"
                />
              </div>

              <Button
                onClick={authMode === 'otp' ? handleSendOtp : handleSendMagicLink}
                disabled={loading || !email}
                className="w-full h-11"
              >
                {loading ? (
                  'Sending...'
                ) : authMode === 'otp' ? (
                  'Send verification code'
                ) : (
                  'Send sign-in link'
                )}
              </Button>

              <p className="text-xs text-center text-muted-foreground">
                {authMode === 'otp'
                  ? "We'll email you a 6-digit code to verify your identity"
                  : "We'll email you a link to sign in instantly"}
              </p>
            </>
          )}

          {/* OTP Verification Input */}
          {otpSent && (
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
                    setOtpSent(false);
                    setOtp('');
                  }}
                  className="text-muted-foreground hover:text-foreground transition-colors"
                >
                  Change email
                </button>
                <button
                  onClick={handleResendOtp}
                  disabled={resendTimer > 0 || loading}
                  className="text-primary hover:underline disabled:opacity-50 disabled:no-underline"
                >
                  {resendTimer > 0 ? `Resend in ${resendTimer}s` : 'Resend code'}
                </button>
              </div>

              <p className="text-xs text-center text-muted-foreground">
                Didn't receive the code? Check your spam folder or try resending.
              </p>
            </>
          )}

          {/* Magic Link Sent State */}
          {magicLinkSent && (
            <>
              <div className="text-center py-4">
                <div className="mx-auto w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center mb-3">
                  <Mail className="h-6 w-6 text-primary" />
                </div>
                <p className="text-sm text-muted-foreground mb-1">
                  We've sent an email to
                </p>
                <p className="font-medium">{email}</p>
              </div>

              <div className="space-y-2">
                <Button onClick={handleClose} variant="outline" className="w-full">
                  Close
                </Button>
                <button
                  onClick={() => {
                    setMagicLinkSent(false);
                    setEmail('');
                  }}
                  className="w-full text-sm text-muted-foreground hover:text-foreground transition-colors"
                >
                  Use a different email
                </button>
              </div>

              <p className="text-xs text-center text-muted-foreground">
                Click the link in the email to sign in. The link expires in 1 hour.
              </p>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
