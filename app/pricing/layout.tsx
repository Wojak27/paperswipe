import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Pricing',
  description: 'PaperSwipe is free forever with 10 saves/day. Get Alpha Lifetime access for unlimited saves, PDF uploads, Zotero imports, and graph exploration — one-time payment.',
  keywords: [
    'paperswipe pricing',
    'research tool pricing',
    'arxiv app subscription',
    'academic software pricing',
    'research paper app cost',
    'zotero alternative pricing',
  ],
  alternates: {
    canonical: '/pricing',
  },
  openGraph: {
    title: 'Pricing | PaperSwipe',
    description: 'Free forever plan available. Get Alpha Lifetime access for unlimited saves and AI-powered recommendations.',
    url: 'https://paperswipe.co/pricing',
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: 'Pricing | PaperSwipe',
    description: 'Free forever plan available. Get Alpha Lifetime access for unlimited features.',
  },
};

export default function PricingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
