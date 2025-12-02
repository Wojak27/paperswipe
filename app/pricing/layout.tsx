import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Pricing - PaperSwipe',
  description: 'Choose the perfect plan for your research workflow. Free forever plan available, or upgrade to Pro for unlimited features and AI-powered recommendations.',
  keywords: [
    'paperswipe pricing',
    'research tool pricing',
    'arxiv app subscription',
    'academic software pricing',
    'research paper app cost',
  ],
  openGraph: {
    title: 'Pricing | PaperSwipe',
    description: 'Free forever plan available. Upgrade to Pro for unlimited features and AI-powered recommendations.',
    url: 'https://paperswipe.com/pricing',
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: 'Pricing | PaperSwipe',
    description: 'Free forever plan available. Upgrade to Pro for unlimited features.',
  },
};

export default function PricingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
