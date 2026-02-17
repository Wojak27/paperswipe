'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { createClient } from '@/lib/supabase/client';
import { useToast } from '@/components/ui/toast';
import { useAuthStore } from '@/lib/store';
import {
  CheckCircle,
  Mail,
  Layers,
  BookOpen,
  PenTool,
  Sparkles,
  FolderOpen,
  Share2,
} from 'lucide-react';

const STORAGE_KEY = 'betaWelcomePopupSeen';
const SHOW_DELAY_MS = 3000;

const FEATURES = [
  {
    icon: Sparkles,
    title: 'Swipe to discover',
    desc: '474M+ papers from arXiv, bioRxiv & medRxiv. AI learns your taste.',
  },
  {
    icon: FolderOpen,
    title: 'Your research bucket',
    desc: 'Save papers into projects. Replace scattered tabs, PDFs, and Zotero exports.',
  },
  {
    icon: PenTool,
    title: 'Annotate & take notes',
    desc: 'Highlight PDFs, draw on figures, and write Markdown notes — all in one place.',
  },
  {
    icon: Share2,
    title: 'Graph exploration',
    desc: 'Visualize citation networks. Discover related work you never knew existed.',
  },
  {
    icon: Layers,
    title: 'Zotero import & export',
    desc: 'Bring your existing library in or export back out. No vendor lock-in.',
  },
  {
    icon: BookOpen,
    title: 'Works everywhere',
    desc: 'Cloud-synced across desktop, tablet, and mobile. Read on the go.',
  },
];

export default function BetaWelcomePopup() {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);
  const { showToast } = useToast();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  useEffect(() => {
    if (isAuthenticated) return;
    try {
      if (localStorage.getItem(STORAGE_KEY)) return;
    } catch {
      return;
    }
    const timer = setTimeout(() => setOpen(true), SHOW_DELAY_MS);
    return () => clearTimeout(timer);
  }, [isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated && open) setOpen(false);
  }, [isAuthenticated, open]);

  const markSeen = () => {
    try { localStorage.setItem(STORAGE_KEY, 'true'); } catch {}
  };

  const handleClose = () => {
    markSeen();
    setOpen(false);
    setEmail('');
    setOtp('');
    setEmailSent(false);
    setResendTimer(0);
  };

  const startResendTimer = () => {
    setResendTimer(60);
    const interval = setInterval(() => {
      setResendTimer((prev) => {
        if (prev <= 1) { clearInterval(interval); return 0; }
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
        options: { emailRedirectTo: `${appUrl}/deck`, shouldCreateUser: true },
      });
      if (error) {
        showToast({ message: error.message, type: 'error' });
      } else {
        markSeen();
        setEmailSent(true);
        startResendTimer();
        showToast({ message: 'Check your email for sign-in options', type: 'success' });
      }
    } catch {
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
      const { error } = await supabase.auth.verifyOtp({ email, token: otp, type: 'email' });
      if (error) {
        showToast({ message: 'Invalid or expired code. Please try again.', type: 'error' });
      } else {
        showToast({ message: 'Successfully signed in!', type: 'success' });
        handleClose();
        window.location.href = '/deck';
      }
    } catch {
      showToast({ message: 'Failed to verify code', type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setGoogleLoading(true);
    markSeen();
    try {
      const supabase = createClient();
      const appUrl = process.env.NEXT_PUBLIC_APP_URL || window.location.origin;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${appUrl}/deck` },
      });
      if (error) {
        showToast({ message: error.message, type: 'error' });
        setGoogleLoading(false);
      }
    } catch {
      showToast({ message: 'Failed to initiate Google login', type: 'error' });
      setGoogleLoading(false);
    }
  };

  if (!open) return null;

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[520px] p-0 overflow-hidden max-h-[90vh] overflow-y-auto">
        {/* Header: Logo + headline + beta badge */}
        <div className="bg-gradient-to-br from-teal-600/10 via-emerald-500/5 to-transparent px-6 pt-6 pb-4">
          <div className="flex items-center gap-3 mb-4">
            <Image
              src="/icon-96.png"
              alt="PaperSwipe"
              width={40}
              height={40}
              className="rounded-lg dark:invert"
            />
            <div>
              <h2 className="text-lg sm:text-xl font-bold tracking-tight">PaperSwipe</h2>
              <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-gradient-to-r from-teal-600 to-emerald-500 text-[10px] font-bold text-white">
                Beta Pricing
              </div>
            </div>
          </div>
          <p className="text-sm sm:text-base font-semibold mb-1">
            Replace your entire research stack.
          </p>
          <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
            Stop juggling Google Scholar, browser tabs, and Zotero.
            Discover, read, annotate, and organize &mdash; all in one place.
          </p>
        </div>

        <div className="px-6 pb-6 space-y-5">
          {/* Features grid */}
          {!emailSent && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {FEATURES.map((f) => (
                <div key={f.title} className="flex gap-2.5 items-start">
                  <div className="mt-0.5 flex-shrink-0 w-7 h-7 rounded-lg bg-teal-600/10 dark:bg-teal-400/10 flex items-center justify-center">
                    <f.icon className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold leading-tight">{f.title}</p>
                    <p className="text-[11px] text-muted-foreground leading-snug">{f.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Beta pricing callout */}
          {!emailSent && (
            <div className="flex items-center gap-3 p-3 rounded-lg bg-gradient-to-r from-teal-600/5 to-emerald-500/5 border border-teal-600/15">
              <div className="flex-shrink-0">
                <CheckCircle className="w-5 h-5 text-teal-600 dark:text-teal-400" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold">
                  Pro at &euro;4.99/month &mdash; locked in forever
                </p>
                <p className="text-[11px] text-muted-foreground">
                  After Beta: &euro;9.99/month. Free tier available with no credit card.
                </p>
              </div>
            </div>
          )}

          {/* Auth: initial state */}
          {!emailSent && (
            <>
              {/* Google */}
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
                      <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                      <path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                      <path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                      <path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                    </svg>
                    Continue with Google
                  </>
                )}
              </Button>

              {/* Divider */}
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

              {/* Email input */}
              <div className="space-y-2">
                <Input
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleSendEmail(); }}
                  className="h-11"
                />
                <Button
                  onClick={handleSendEmail}
                  disabled={loading || !email || googleLoading}
                  className="w-full h-11"
                >
                  {loading ? 'Sending...' : 'Get Started Free'}
                </Button>
                <p className="text-[11px] text-center text-muted-foreground">
                  Passwordless sign-in &mdash; we'll email you a 6-digit code
                </p>
              </div>
            </>
          )}

          {/* OTP verification */}
          {emailSent && (
            <div className="space-y-4">
              <div className="text-center py-2">
                <div className="mx-auto w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center mb-3">
                  <Mail className="h-6 w-6 text-primary" />
                </div>
                <p className="text-sm text-muted-foreground mb-1">Code sent to</p>
                <p className="font-medium">{email}</p>
              </div>

              <div className="space-y-2">
                <Input
                  type="text"
                  placeholder="000000"
                  value={otp}
                  onChange={(e) => {
                    const value = e.target.value.replace(/\D/g, '').slice(0, 6);
                    setOtp(value);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && otp.length === 6) handleVerifyOtp();
                  }}
                  className="h-11 text-center text-2xl tracking-widest font-mono"
                  maxLength={6}
                  autoFocus
                />
                <p className="text-xs text-muted-foreground text-center">
                  Check your spam folder if you don't see the email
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
                  onClick={() => { setEmailSent(false); setOtp(''); }}
                  className="text-muted-foreground hover:text-foreground transition-colors"
                >
                  Back
                </button>
                <button
                  onClick={() => { setOtp(''); handleSendEmail(); }}
                  disabled={resendTimer > 0 || loading}
                  className="text-primary hover:underline disabled:opacity-50 disabled:no-underline"
                >
                  {resendTimer > 0 ? `Resend in ${resendTimer}s` : 'Resend email'}
                </button>
              </div>
            </div>
          )}

          {/* Dismiss */}
          {!emailSent && (
            <button
              onClick={handleClose}
              className="w-full text-center text-xs text-muted-foreground hover:text-foreground transition-colors pt-1"
            >
              Maybe later
            </button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
