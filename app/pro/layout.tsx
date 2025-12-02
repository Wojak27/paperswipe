import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Upgrade to Pro | PaperSwipe',
  description: 'Unlock unlimited features with PaperSwipe Pro. Get AI-powered smart mode, unlimited decks, advanced search, and priority support for your research workflow.',
  keywords: [
    'paperswipe pro',
    'research tool subscription',
    'upgrade to pro',
    'premium research app',
    'AI research tool',
  ],
  openGraph: {
    title: 'Upgrade to Pro | PaperSwipe',
    description: 'Unlock unlimited features: AI-powered smart mode, unlimited decks, advanced search, and more.',
    url: 'https://paperswipe.com/pro',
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
