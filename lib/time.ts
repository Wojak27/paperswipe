/**
 * Returns a human-readable relative time string (e.g., "2 days ago")
 */
export function timeAgo(date: Date | string): string {
  const past = typeof date === 'string' ? new Date(date) : date;
  const pastMs = past instanceof Date ? past.getTime() : NaN;
  // An unparseable date is unknown, not "just now".
  if (Number.isNaN(pastMs)) return '';

  const diffMs = Date.now() - pastMs;
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);
  const diffWeek = Math.floor(diffDay / 7);
  const diffMonth = Math.floor(diffDay / 30);
  const diffYear = Math.floor(diffDay / 365);

  if (diffSec < 60) return 'just now';
  if (diffMin < 60) return `${diffMin} min${diffMin > 1 ? 's' : ''} ago`;
  if (diffHour < 24) return `${diffHour} hour${diffHour > 1 ? 's' : ''} ago`;
  if (diffDay < 7) return `${diffDay} day${diffDay > 1 ? 's' : ''} ago`;
  if (diffWeek < 5) return `${diffWeek} week${diffWeek > 1 ? 's' : ''} ago`;
  // Months are counted in 30-day blocks, so days 360-364 are "12 months" and
  // must not fall through to the year branch (which would say "0 year ago").
  if (diffDay < 365) return `${diffMonth} month${diffMonth > 1 ? 's' : ''} ago`;
  return `${diffYear} year${diffYear > 1 ? 's' : ''} ago`;
}

/**
 * Get today's date in YYYY-MM-DD format, in UTC.
 * Daily quotas key on this, so they reset at 00:00 UTC for every user.
 */
export function getTodayDateString(): string {
  const now = new Date();
  return now.toISOString().split('T')[0];
}

/**
 * Parse date from arXiv format
 */
export function parseArxivDate(dateStr: string): Date {
  return new Date(dateStr);
}

/**
 * Returns time remaining until 24 hours after the given date
 * Format: "23h 45m left" or "2h 15m left" or "45m left"
 */
export function timeRemaining(savedAt: Date | string): string {
  const saved = typeof savedAt === 'string' ? new Date(savedAt) : savedAt;
  const expiryTime = saved.getTime() + (24 * 60 * 60 * 1000); // 24 hours from saved
  const now = Date.now();
  const remaining = expiryTime - now;

  // If expired or about to expire (an unparseable date has no time left either)
  if (Number.isNaN(remaining) || remaining <= 0) return 'expired';
  if (remaining < 60000) return '< 1m left'; // Less than 1 minute

  const remainingMin = Math.floor(remaining / 60000);
  const remainingHour = Math.floor(remainingMin / 60);
  const remainingMinRemainder = remainingMin % 60;

  if (remainingHour > 0) {
    if (remainingMinRemainder > 0) {
      return `${remainingHour}h ${remainingMinRemainder}m left`;
    }
    return `${remainingHour}h left`;
  }

  return `${remainingMin}m left`;
}

/**
 * Returns color class based on time remaining
 */
export function getTimeRemainingColor(savedAt: Date | string): string {
  const saved = typeof savedAt === 'string' ? new Date(savedAt) : savedAt;
  const expiryTime = saved.getTime() + (24 * 60 * 60 * 1000);
  const now = Date.now();
  const remaining = expiryTime - now;

  const hoursRemaining = remaining / (60 * 60 * 1000);

  if (hoursRemaining > 12) return 'text-green-600';
  if (hoursRemaining > 6) return 'text-yellow-600';
  return 'text-red-600';
}
