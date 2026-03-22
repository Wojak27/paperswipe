'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import AuthGateModal from '@/components/authentication/AuthGateModal';

export default function ExtensionAuthPage() {
  const [status, setStatus] = useState<'loading' | 'success' | 'error' | 'needs-auth'>('needs-auth');
  const [message, setMessage] = useState('Sign in to connect the Paperswipe extension.');
  const [showAuthModal, setShowAuthModal] = useState(false);

  useEffect(() => {
    async function handleAuth() {
      try {
        const supabase = createClient();
        const { data: { session } } = await supabase.auth.getSession();

        if (!session) {
          setStatus('needs-auth');
          setMessage('Sign in to connect the Paperswipe extension.');
          return;
        }

        // Send tokens to extension via postMessage
        // The extension's auth-listener content script will capture these
        window.postMessage({
          type: 'PAPERSWIPE_AUTH',
          accessToken: session.access_token,
          refreshToken: session.refresh_token,
          expiresAt: session.expires_at,
        }, '*');

        // Also store in localStorage as backup
        localStorage.setItem('paperswipe_extension_auth', JSON.stringify({
          accessToken: session.access_token,
          refreshToken: session.refresh_token,
          expiresAt: session.expires_at,
          timestamp: Date.now(),
        }));

        setStatus('success');
        setMessage('Connected! You can close this tab and return to the extension.');

        // Auto-close after a delay
        setTimeout(() => {
          window.close();
        }, 3000);
      } catch (error) {
        console.error('Extension auth error:', error);
        setStatus('error');
        setMessage('Failed to connect to extension. Please try again.');
      }
    }

    handleAuth();

    // Also listen for auth state changes (in case user logs in via modal)
    const supabase = createClient();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' && session) {
        handleAuth();
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="text-center p-8 max-w-md">
        {status === 'loading' && (
          <>
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
            <p className="text-muted-foreground">{message}</p>
          </>
        )}
        {status === 'success' && (
          <>
            <div className="text-4xl mb-4">✓</div>
            <h1 className="text-xl font-semibold mb-2">Connected!</h1>
            <p className="text-muted-foreground">{message}</p>
            <p className="text-sm text-muted-foreground mt-4">
              This tab will close automatically...
            </p>
          </>
        )}
        {status === 'needs-auth' && (
          <>
            <div className="text-4xl mb-4">🔐</div>
            <h1 className="text-xl font-semibold mb-2">Connect Extension</h1>
            <p className="text-muted-foreground mb-6">{message}</p>
            <button
              onClick={() => setShowAuthModal(true)}
              className="px-6 py-3 bg-primary text-primary-foreground rounded-md font-medium hover:bg-primary/90 transition-colors"
            >
              Sign In to Connect
            </button>
          </>
        )}
        {status === 'error' && (
          <>
            <div className="text-4xl mb-4">⚠️</div>
            <h1 className="text-xl font-semibold mb-2">Connection Failed</h1>
            <p className="text-muted-foreground mb-6">{message}</p>
            <button
              onClick={() => window.location.reload()}
              className="px-6 py-3 bg-primary text-primary-foreground rounded-md font-medium hover:bg-primary/90 transition-colors"
            >
              Try Again
            </button>
          </>
        )}
      </div>

      <AuthGateModal
        open={showAuthModal}
        onClose={() => setShowAuthModal(false)}
      />
    </div>
  );
}
