'use client';

import { useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { CheckCircle, XCircle, X } from 'lucide-react';

export default function StripeStatusBanner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [show, setShow] = useState(false);
  const [status, setStatus] = useState<'success' | 'canceled' | 'pending' | null>(null);

  useEffect(() => {
    const success = searchParams.get('success');
    const canceled = searchParams.get('canceled');
    const pending = searchParams.get('pending');

    if (success === 'true') {
      setStatus('success');
      setShow(true);
      // Auto-hide after 10 seconds
      setTimeout(() => setShow(false), 10000);
    } else if (canceled === 'true') {
      setStatus('canceled');
      setShow(true);
      // Auto-hide after 5 seconds
      setTimeout(() => setShow(false), 5000);
    } else if (pending === 'true') {
      setStatus('pending');
      setShow(true);
      // Auto-hide after 8 seconds
      setTimeout(() => setShow(false), 8000);
    }
  }, [searchParams]);

  const handleClose = () => {
    setShow(false);
    // Clean up URL parameters
    router.replace('/me/settings', { scroll: false });
  };

  if (!show || !status) return null;

  return (
    <div className="mb-6">
      {status === 'success' && (
        <div className="relative p-4 bg-green-500/10 border border-green-500/20 rounded-lg">
          <button
            onClick={handleClose}
            className="absolute top-4 right-4 text-green-600 hover:text-green-700"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="flex items-start gap-3">
            <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-green-600 mb-1">
                Welcome to PaperSwipe Beta Lifetime!
              </h3>
              <p className="text-sm text-green-700">
                Your payment was successful. You now have lifetime access to all premium features including Smart Mode,
                unlimited projects, priority support, and early access to new features.
              </p>
              <p className="text-sm text-green-700 mt-2">
                Try out <strong>Smart Mode</strong> in the paper feed for AI-powered recommendations!
              </p>
            </div>
          </div>
        </div>
      )}

      {status === 'canceled' && (
        <div className="relative p-4 bg-yellow-500/10 border border-yellow-500/20 rounded-lg">
          <button
            onClick={handleClose}
            className="absolute top-4 right-4 text-yellow-600 hover:text-yellow-700"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="flex items-start gap-3">
            <XCircle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-yellow-600 mb-1">
                Payment Canceled
              </h3>
              <p className="text-sm text-yellow-700">
                Your payment was canceled. You can try again anytime by clicking the upgrade button below.
              </p>
            </div>
          </div>
        </div>
      )}

      {status === 'pending' && (
        <div className="relative p-4 bg-blue-500/10 border border-blue-500/20 rounded-lg">
          <button
            onClick={handleClose}
            className="absolute top-4 right-4 text-blue-600 hover:text-blue-700"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="flex items-start gap-3">
            <div className="w-5 h-5 flex-shrink-0 mt-0.5">
              <div className="w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
            </div>
            <div>
              <h3 className="font-semibold text-blue-600 mb-1">
                Processing Your Payment
              </h3>
              <p className="text-sm text-blue-700">
                Your payment is being processed. This usually takes a few seconds. Please refresh the page in a moment to see your premium features.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
