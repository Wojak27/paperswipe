import { Metadata } from 'next';

export const metadata: Metadata = {
  title: "The Researcher's Toolkit - Blog",
  description:
    "Essential guides for researchers: how to read papers, write effectively, structure arguments, give talks, and pursue important problems.",
  keywords: [
    'how to read research papers',
    'academic writing guide',
    'research talk tips',
    'researcher toolkit',
    'academic skills',
    'research methodology',
  ],
  alternates: {
    canonical: '/blog',
  },
  openGraph: {
    title: "The Researcher's Toolkit | PaperSwipe Blog",
    description:
      'Essential guides for researchers on reading, writing, presenting, and pursuing impactful research.',
    url: 'https://paperswipe.co/blog',
    type: 'website',
  },
};

export default function BlogLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
