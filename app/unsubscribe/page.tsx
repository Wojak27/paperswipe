'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useState, Suspense } from 'react';

function UnsubscribeContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token');
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');

  useEffect(() => {
    if (!token) {
      setStatus('success');
      return;
    }

    fetch('/api/email/unsubscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    })
      .then(() => setStatus('success'))
      .catch(() => setStatus('error'));
  }, [token]);

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="max-w-md w-full text-center space-y-4">
        {status === 'loading' && (
          <>
            <h1 className="text-2xl font-bold">Unsubscribing...</h1>
            <p className="text-muted-foreground">Please wait.</p>
          </>
        )}

        {status === 'success' && (
          <>
            <h1 className="text-2xl font-bold">You&apos;ve been unsubscribed</h1>
            <p className="text-muted-foreground">
              You will no longer receive emails from PaperSwipe.
            </p>
            <p className="text-sm text-muted-foreground">
              Changed your mind? You can re-enable emails in your{' '}
              <a href="/console/settings/email" className="underline hover:text-foreground">
                email preferences
              </a>.
            </p>
          </>
        )}

        {status === 'error' && (
          <>
            <h1 className="text-2xl font-bold">Something went wrong</h1>
            <p className="text-muted-foreground">
              We couldn&apos;t process your request. Please try again or contact support.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

export default function UnsubscribePage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-muted-foreground">Loading...</p>
      </div>
    }>
      <UnsubscribeContent />
    </Suspense>
  );
}
