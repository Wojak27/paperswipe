import { describe, it, expect, beforeEach, vi } from 'vitest';
import { timeAgo, getTodayDateString, parseArxivDate, timeRemaining, getTimeRemainingColor } from '@/lib/time';

const NOW = new Date('2026-06-15T12:00:00Z');
const ago = (ms: number) => new Date(NOW.getTime() - ms);
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});

describe('timeAgo', () => {
  it.each([
    [30_000, 'just now'],
    [MIN, '1 min ago'],
    [5 * MIN, '5 mins ago'],
    [HOUR, '1 hour ago'],
    [23 * HOUR, '23 hours ago'],
    [DAY, '1 day ago'],
    [6 * DAY, '6 days ago'],
    [7 * DAY, '1 week ago'],
    [34 * DAY, '4 weeks ago'],
    [35 * DAY, '1 month ago'],
    [200 * DAY, '6 months ago'],
    [365 * DAY, '1 year ago'],
    [800 * DAY, '2 years ago'],
  ])('%d ms ago -> %s', (ms, expected) => {
    expect(timeAgo(ago(ms))).toBe(expected);
  });

  it('never says "0 year ago" in the gap between 12 months and a full year', () => {
    // Regression: days 360-364 fell through to the year branch with diffYear = 0.
    for (const days of [360, 361, 362, 363, 364]) {
      expect(timeAgo(ago(days * DAY))).toBe('12 months ago');
    }
  });

  it('accepts ISO strings', () => {
    expect(timeAgo('2026-06-15T09:00:00Z')).toBe('3 hours ago');
  });

  it('treats future dates as just now', () => {
    expect(timeAgo(new Date(NOW.getTime() + HOUR))).toBe('just now');
  });

  it('returns an empty string for an unparseable date instead of "just now"', () => {
    expect(timeAgo('garbage')).toBe('');
    expect(timeAgo(null as unknown as string)).toBe('');
  });
});

describe('getTodayDateString', () => {
  it('returns the UTC date as YYYY-MM-DD', () => {
    expect(getTodayDateString()).toBe('2026-06-15');
    vi.setSystemTime(new Date('2026-12-31T23:59:59Z'));
    expect(getTodayDateString()).toBe('2026-12-31');
  });
});

describe('parseArxivDate', () => {
  it('parses an ISO timestamp', () => {
    expect(parseArxivDate('2024-01-02T03:04:05Z').toISOString()).toBe('2024-01-02T03:04:05.000Z');
  });
});

describe('timeRemaining', () => {
  it.each([
    [0, '24h left'],
    [15 * MIN, '23h 45m left'],
    [22 * HOUR, '2h left'],
    [23 * HOUR + 15 * MIN, '45m left'],
    [24 * HOUR - 30_000, '< 1m left'],
    [24 * HOUR, 'expired'],
    [3 * DAY, 'expired'],
  ])('saved %d ms ago -> %s', (ms, expected) => {
    expect(timeRemaining(ago(ms))).toBe(expected);
  });

  it('accepts ISO strings', () => {
    expect(timeRemaining('2026-06-15T10:00:00Z')).toBe('22h left');
  });

  it('reports an unparseable date as expired rather than "NaNm left"', () => {
    expect(timeRemaining('garbage')).toBe('expired');
  });
});

describe('getTimeRemainingColor', () => {
  it('goes green -> yellow -> red as the deadline approaches', () => {
    expect(getTimeRemainingColor(ago(HOUR))).toBe('text-green-600');
    expect(getTimeRemainingColor(ago(14 * HOUR))).toBe('text-yellow-600');
    expect(getTimeRemainingColor(ago(20 * HOUR))).toBe('text-red-600');
    expect(getTimeRemainingColor('2026-06-10T00:00:00Z')).toBe('text-red-600');
  });
});
