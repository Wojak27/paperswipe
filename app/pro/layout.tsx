import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Upgrade to Pro',
  description: 'Unlock unlimited features with PaperSwipe Pro. Unlimited saves, PDF uploads, Zotero imports/exports, graph exploration, and web access on all devices.',
  keywords: [
    'paperswipe pro',
    'research tool subscription',
    'upgrade to pro',
    'premium research app',
    'AI research tool',
  ],
  alternates: {
    canonical: '/pro',
  },
  openGraph: {
    title: 'Upgrade to Pro | PaperSwipe',
    description: 'Unlock unlimited features: unlimited saves, PDF uploads, Zotero imports, graph exploration, and more.',
    url: 'https://paperswipe.co/pro',
    type: 'website',
  },
};

export default function ProLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
