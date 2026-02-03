import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'FAQ - Frequently Asked Questions',
  description: 'Find answers to common questions about PaperSwipe. Learn how to discover research papers, use AI recommendations, organize your library, and more.',
  keywords: [
    'paperswipe faq',
    'research paper app help',
    'how to use paperswipe',
    'paper discovery help',
    'arxiv paper reader faq',
  ],
  alternates: {
    canonical: '/faq',
  },
  openGraph: {
    title: 'FAQ - Frequently Asked Questions | PaperSwipe',
    description: 'Find answers to common questions about discovering and organizing research papers with PaperSwipe.',
    url: 'https://paperswipe.co/faq',
    type: 'website',
  },
};

export default function FAQLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
