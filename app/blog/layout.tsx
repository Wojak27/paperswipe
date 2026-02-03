import { Metadata } from 'next';

export const metadata: Metadata = {
  title: "Blog — Research Guides & Writing Tips",
  description:
    "Guides for researchers: how to read papers, write effectively, and publish in AI, physics, computer science, and more. Field-specific 2026 writing guides included.",
  keywords: [
    'how to write research paper',
    'academic writing guide 2026',
    'research paper tips',
    'how to read research papers',
    'conference paper writing',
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
