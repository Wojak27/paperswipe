'use client';

import CookieConsentBanner from 'react-cookie-consent';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export default function CookieConsent() {
  const isLandingPage = usePathname() === '/';
  return (
    <CookieConsentBanner
      location="bottom"
      buttonText="Accept"
      declineButtonText="Decline"
      enableDeclineButton
      cookieName="paperswipe-gdpr-consent"
      style={{
        background: 'hsl(var(--background))',
        borderTop: '1px solid hsl(var(--border))',
        color: 'hsl(var(--foreground))',
        padding: isLandingPage ? '0.5rem max(1rem, (100% - 68rem) / 2)' : '1rem',
        position: isLandingPage ? 'static' : 'fixed',
        alignItems: 'center',
      }}
      contentStyle={isLandingPage ? { flex: "1 1 24rem", margin: "0.5rem 0" } : {}}
      buttonWrapperClasses="flex flex-wrap items-center"
      buttonStyle={{
        background: 'hsl(var(--primary))',
        color: 'hsl(var(--primary-foreground))',
        fontSize: '14px',
        fontWeight: '500',
        padding: '0.5rem 1.5rem',
        borderRadius: '0.375rem',
        border: 'none',
        cursor: 'pointer',
      }}
      declineButtonStyle={{
        background: 'transparent',
        color: 'hsl(var(--muted-foreground))',
        fontSize: '14px',
        fontWeight: '500',
        padding: '0.5rem 1.5rem',
        borderRadius: '0.375rem',
        border: '1px solid hsl(var(--border))',
        cursor: 'pointer',
      }}
      expires={365}
      overlay={false}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4 max-w-6xl mx-auto">
        <div className="flex-1">
          <p className="text-sm">
            We use essential cookies to ensure our website works properly and to improve your
            experience. By clicking "Accept", you agree to our use of cookies.{' '}
            <Link href="/privacy" className="underline hover:text-primary">
              Learn more
            </Link>
          </p>
        </div>
      </div>
    </CookieConsentBanner>
  );
}
