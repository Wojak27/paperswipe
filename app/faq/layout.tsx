import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'FAQ - Frequently Asked Questions | PaperSwipe',
  description: 'Find answers to common questions about PaperSwipe. Learn how to discover research papers, use AI recommendations, organize your library, and more.',
  keywords: [
    'paperswipe faq',
    'research paper app help',
    'how to use paperswipe',
    'arxiv app questions',
    'paper discovery help',
  ],
  openGraph: {
    title: 'FAQ | PaperSwipe',
    description: 'Find answers to common questions about discovering and organizing research papers with PaperSwipe.',
    url: 'https://paperswipe.com/faq',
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
