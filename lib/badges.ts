export interface Badge {
  text: string;
  variant: 'new' | 'code' | 'long' | 'default';
}

interface Paper {
  id: string;
  title: string;
  abstract?: string;
  published_at?: string;
  code_url?: string;
  categories?: string[];
}

/**
 * Generate auto-badges for a paper based on its metadata
 * Returns up to 3 relevant badges
 */
export function generateBadges(paper: Paper): Badge[] {
  const badges: Badge[] = [];

  // "New" badge - published in last 7 days
  if (paper.published_at) {
    const publishedDate = new Date(paper.published_at);
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    if (publishedDate >= sevenDaysAgo) {
      badges.push({ text: 'New', variant: 'new' });
    }
  }

  // "Has Code" badge - if code_url exists
  if (paper.code_url) {
    badges.push({ text: 'Has Code', variant: 'code' });
  }

  // "Long Read" badge - if abstract is longer than 500 characters
  if (paper.abstract && paper.abstract.length > 500) {
    badges.push({ text: 'Long Read', variant: 'long' });
  }

  // Limit to 3 badges max
  return badges.slice(0, 3);
}

/**
 * Get Tailwind classes for a badge variant
 */
export function getBadgeClasses(variant: Badge['variant']): string {
  const baseClasses = 'px-2 py-1 text-xs rounded-md font-medium';

  switch (variant) {
    case 'new':
      return `${baseClasses} bg-emerald-100 text-emerald-700 border border-emerald-300`;
    case 'code':
      return `${baseClasses} bg-blue-100 text-blue-700 border border-blue-300`;
    case 'long':
      return `${baseClasses} bg-amber-100 text-amber-700 border border-amber-300`;
    default:
      return `${baseClasses} bg-gray-100 text-gray-700 border border-gray-300`;
  }
}
