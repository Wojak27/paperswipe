import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Leaderboard - Most Popular Papers | PaperSwipe',
  description: 'Discover the most popular research papers on PaperSwipe. See what papers the research community is excited about right now.',
  keywords: [
    'popular research papers',
    'trending arxiv papers',
    'most cited papers',
    'research leaderboard',
    'top AI papers',
    'trending research',
  ],
  openGraph: {
    title: 'Most Popular Papers | PaperSwipe',
    description: 'Discover trending research papers and see what the community is reading.',
    url: 'https://paperswipe.com/leaderboard',
    type: 'website',
  },
};

export default function LeaderboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
