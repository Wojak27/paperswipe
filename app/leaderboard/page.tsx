'use client';

import { useState, useEffect, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import {
  TrendingUp,
  Flame,
  Bookmark,
  Trophy,
  ArrowUpRight,
  Percent,
} from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import LeaderboardFilters from '@/components/LeaderboardFilters';
import LeaderboardAuthorCard from '@/components/LeaderboardAuthorCard';
import RisingBadge from '@/components/RisingBadge';

interface Field {
  id: string;
  display_name: string;
}

interface PaperStats {
  work_id: string;
  title: string;
  authors: string[];
  publication_date: string;
  pdf_url: string;
  hot_count: number;
  bookmark_count: number;
  skip_count: number;
  positive_count: number;
  popularity_score: number;
  save_rate: number | null;
  last_hot_at: string | null;
  field: Field | null;
}

interface RisingPaper extends PaperStats {
  this_week_count: number;
  prev_week_count: number;
  growth_rate: number;
}

interface Author {
  author_id: string;
  display_name: string;
  total_saves: number;
  total_papers_saved: number;
  weekly_saves: number;
  monthly_saves: number;
  saves_for_period: number;
}

interface LeaderboardStats {
  totalPapers: number;
  totalSaves: number;
  totalBookmarks: number;
  totalSkips: number;
  totalInteractions: number;
}

function LeaderboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // State from URL params
  const [view, setView] = useState(searchParams.get('view') || 'papers');
  const [period, setPeriod] = useState(searchParams.get('period') || 'all');
  const [field, setField] = useState<string | null>(
    searchParams.get('field') || null
  );

  // Data state
  const [leaderboard, setLeaderboard] = useState<PaperStats[]>([]);
  const [rising, setRising] = useState<RisingPaper[]>([]);
  const [authors, setAuthors] = useState<Author[]>([]);
  const [stats, setStats] = useState<LeaderboardStats | null>(null);
  const [fields, setFields] = useState<Field[]>([]);
  const [loading, setLoading] = useState(true);

  // Update URL when filters change
  useEffect(() => {
    const params = new URLSearchParams();
    if (view !== 'papers') params.set('view', view);
    if (period !== 'all') params.set('period', period);
    if (field) params.set('field', field);

    const queryString = params.toString();
    router.replace(`/leaderboard${queryString ? `?${queryString}` : ''}`, {
      scroll: false,
    });
  }, [view, period, field, router]);

  // Fetch data when filters change
  useEffect(() => {
    fetchLeaderboard();
  }, [view, period, field]);

  const fetchLeaderboard = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        view,
        period,
        limit: '50',
      });
      if (field) params.set('field', field);

      const response = await fetch(`/api/leaderboard?${params}`);
      const data = await response.json();

      setStats(data.stats || null);
      setFields(data.fields || []);

      if (view === 'papers') {
        setLeaderboard(data.leaderboard || []);
      } else if (view === 'rising') {
        setRising(data.rising || []);
      } else if (view === 'authors') {
        setAuthors(data.authors || []);
      }
    } catch (error) {
      console.error('Error fetching leaderboard:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatNumber = (num: number) => {
    if (num >= 1000) {
      return `${(num / 1000).toFixed(1)}k`;
    }
    return num.toString();
  };

  const getRankColor = (rank: number) => {
    if (rank === 1) return 'from-yellow-400 to-yellow-600';
    if (rank === 2) return 'from-gray-300 to-gray-400';
    if (rank === 3) return 'from-orange-400 to-orange-600';
    return 'from-slate-200 to-slate-300';
  };

  const getRankIcon = (rank: number) => {
    if (rank <= 3) {
      return <Trophy className="w-5 h-5 text-white" />;
    }
    return (
      <span className="text-slate-700 dark:text-slate-300 font-bold">
        {rank}
      </span>
    );
  };

  const periodLabel =
    period === 'week'
      ? 'This Week'
      : period === 'month'
      ? 'This Month'
      : 'All Time';

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-purple-100 to-pink-100 dark:from-purple-900/30 dark:to-pink-900/30 rounded-full text-purple-700 dark:text-purple-300 text-sm font-semibold mb-4">
            <Trophy className="w-4 h-4" />
            Community Favorites
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold mb-4 bg-gradient-to-r from-primary to-purple-600 bg-clip-text text-transparent">
            Paper Leaderboard
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            Discover the most popular papers in the PaperSwipe community
          </p>
        </div>

        {/* Stats Cards */}
        {stats && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
            <div className="bg-card border border-border rounded-xl p-4">
              <div className="text-2xl font-bold text-foreground">
                {formatNumber(stats.totalPapers)}
              </div>
              <div className="text-sm text-muted-foreground">Papers Tracked</div>
            </div>
            <div className="bg-card border border-border rounded-xl p-4">
              <div className="text-2xl font-bold text-orange-600 dark:text-orange-400">
                {formatNumber(stats.totalSaves)}
              </div>
              <div className="text-sm text-muted-foreground">
                Saves {periodLabel}
              </div>
            </div>
            <div className="bg-card border border-border rounded-xl p-4">
              <div className="text-2xl font-bold text-blue-600 dark:text-blue-400">
                {formatNumber(stats.totalBookmarks)}
              </div>
              <div className="text-sm text-muted-foreground">
                Bookmarks {periodLabel}
              </div>
            </div>
            <div className="bg-card border border-border rounded-xl p-4">
              <div className="text-2xl font-bold text-purple-600 dark:text-purple-400">
                {formatNumber(stats.totalInteractions)}
              </div>
              <div className="text-sm text-muted-foreground">
                Swipes {periodLabel}
              </div>
            </div>
          </div>
        )}

        {/* Filters */}
        <div className="mb-8">
          <LeaderboardFilters
            view={view}
            onViewChange={setView}
            period={period}
            onPeriodChange={setPeriod}
            field={field}
            onFieldChange={setField}
            fields={fields}
          />
        </div>

        {/* Content */}
        {loading ? (
          <div className="text-center py-12">
            <div className="inline-block w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin mb-4"></div>
            <p className="text-muted-foreground">Loading leaderboard...</p>
          </div>
        ) : view === 'papers' ? (
          <PapersView
            papers={leaderboard}
            getRankColor={getRankColor}
            getRankIcon={getRankIcon}
          />
        ) : view === 'rising' ? (
          <RisingView
            papers={rising}
            getRankColor={getRankColor}
            getRankIcon={getRankIcon}
          />
        ) : view === 'authors' ? (
          <AuthorsView authors={authors} period={period} />
        ) : null}

        {/* CTA */}
        <div className="mt-12 text-center bg-gradient-to-br from-purple-50 to-blue-50 dark:from-purple-900/20 dark:to-blue-900/20 rounded-2xl p-8 border border-purple-200 dark:border-purple-800">
          <h2 className="text-2xl font-bold mb-3">Want to discover more papers?</h2>
          <p className="text-muted-foreground mb-6 max-w-xl mx-auto">
            Start swiping through papers and find your next research breakthrough
          </p>
          <Link href="/deck">
            <Button
              size="lg"
              className="bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700"
            >
              Start Swiping
              <ArrowUpRight className="ml-2 h-5 w-5" />
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function LeaderboardPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-gradient-to-b from-background to-muted/20 flex items-center justify-center">
        <div className="inline-block w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
      </div>
    }>
      <LeaderboardContent />
    </Suspense>
  );
}

// Papers View Component
function PapersView({
  papers,
  getRankColor,
  getRankIcon,
}: {
  papers: PaperStats[];
  getRankColor: (rank: number) => string;
  getRankIcon: (rank: number) => React.ReactNode;
}) {
  if (papers.length === 0) {
    return (
      <div className="text-center py-12">
        <Trophy className="w-16 h-16 text-muted-foreground mx-auto mb-4 opacity-50" />
        <p className="text-muted-foreground">No papers in the leaderboard yet</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {papers.map((item, index) => {
        const rank = index + 1;
        return (
          <div
            key={item.work_id}
            className="bg-card border border-border rounded-xl p-4 sm:p-6 hover:shadow-lg transition-shadow"
          >
            <div className="flex gap-4">
              {/* Rank Badge */}
              <div className="flex-shrink-0">
                <div
                  className={`w-12 h-12 rounded-full bg-gradient-to-br ${getRankColor(
                    rank
                  )} flex items-center justify-center shadow-md`}
                >
                  {getRankIcon(rank)}
                </div>
              </div>

              {/* Paper Info */}
              <div className="flex-1 min-w-0">
                <h3 className="text-lg font-semibold text-foreground mb-2 line-clamp-2">
                  {item.title}
                </h3>
                <p className="text-sm text-muted-foreground mb-3 line-clamp-1">
                  {item.authors.slice(0, 3).join(', ')}
                  {item.authors.length > 3 && ' et al.'}
                </p>

                {/* Stats */}
                <div className="flex flex-wrap gap-3 sm:gap-4 text-sm">
                  <div className="flex items-center gap-1.5">
                    <Flame className="w-4 h-4 text-orange-500" />
                    <span className="font-medium">{item.positive_count}</span>
                    <span className="text-muted-foreground hidden sm:inline">
                      saves
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Bookmark className="w-4 h-4 text-blue-500" />
                    <span className="font-medium">{item.bookmark_count}</span>
                    <span className="text-muted-foreground hidden sm:inline">
                      bookmarks
                    </span>
                  </div>
                  {item.save_rate !== null && (
                    <div className="flex items-center gap-1.5">
                      <Percent className="w-4 h-4 text-green-500" />
                      <span className="font-medium">
                        {Math.round(item.save_rate * 100)}%
                      </span>
                      <span className="text-muted-foreground hidden sm:inline">
                        save rate
                      </span>
                    </div>
                  )}
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <span className="text-xs">
                      {item.field?.display_name || 'Unknown'} •{' '}
                      {item.publication_date
                        ? new Date(item.publication_date).getFullYear()
                        : ''}
                    </span>
                  </div>
                </div>
              </div>

              {/* View Button */}
              <div className="flex-shrink-0 hidden sm:flex items-center">
                <Link
                  href={`/paper/${item.work_id}`}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-primary/10 hover:bg-primary/20 text-primary rounded-lg transition-colors font-medium"
                >
                  View
                  <ArrowUpRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            {/* Mobile View Button */}
            <div className="mt-3 sm:hidden">
              <Link
                href={`/paper/${item.work_id}`}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-primary/10 hover:bg-primary/20 text-primary rounded-lg transition-colors font-medium"
              >
                View Paper
                <ArrowUpRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// Rising Papers View Component
function RisingView({
  papers,
  getRankColor,
  getRankIcon,
}: {
  papers: RisingPaper[];
  getRankColor: (rank: number) => string;
  getRankIcon: (rank: number) => React.ReactNode;
}) {
  if (papers.length === 0) {
    return (
      <div className="text-center py-12">
        <TrendingUp className="w-16 h-16 text-muted-foreground mx-auto mb-4 opacity-50" />
        <p className="text-muted-foreground">
          No rising papers this week yet. Check back soon!
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {papers.map((item, index) => {
        const rank = index + 1;
        return (
          <div
            key={item.work_id}
            className="bg-card border border-border rounded-xl p-4 sm:p-6 hover:shadow-lg transition-shadow"
          >
            <div className="flex gap-4">
              {/* Rank Badge */}
              <div className="flex-shrink-0">
                <div
                  className={`w-12 h-12 rounded-full bg-gradient-to-br ${getRankColor(
                    rank
                  )} flex items-center justify-center shadow-md`}
                >
                  {getRankIcon(rank)}
                </div>
              </div>

              {/* Paper Info */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <h3 className="text-lg font-semibold text-foreground line-clamp-2">
                    {item.title}
                  </h3>
                  <RisingBadge
                    growthRate={item.growth_rate}
                    thisWeekCount={item.this_week_count}
                    prevWeekCount={item.prev_week_count}
                  />
                </div>
                <p className="text-sm text-muted-foreground mb-3 line-clamp-1">
                  {item.authors.slice(0, 3).join(', ')}
                  {item.authors.length > 3 && ' et al.'}
                </p>

                {/* Stats */}
                <div className="flex flex-wrap gap-3 sm:gap-4 text-sm">
                  <div className="flex items-center gap-1.5">
                    <Flame className="w-4 h-4 text-orange-500" />
                    <span className="font-medium">{item.this_week_count}</span>
                    <span className="text-muted-foreground">this week</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <span>vs {item.prev_week_count} last week</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <span className="text-xs">
                      {item.field?.display_name || 'Unknown'}
                    </span>
                  </div>
                </div>
              </div>

              {/* View Button */}
              <div className="flex-shrink-0 hidden sm:flex items-center">
                <Link
                  href={`/paper/${item.work_id}`}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-primary/10 hover:bg-primary/20 text-primary rounded-lg transition-colors font-medium"
                >
                  View
                  <ArrowUpRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            {/* Mobile View Button */}
            <div className="mt-3 sm:hidden">
              <Link
                href={`/paper/${item.work_id}`}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-primary/10 hover:bg-primary/20 text-primary rounded-lg transition-colors font-medium"
              >
                View Paper
                <ArrowUpRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// Authors View Component
function AuthorsView({
  authors,
  period,
}: {
  authors: Author[];
  period: string;
}) {
  if (authors.length === 0) {
    return (
      <div className="text-center py-12">
        <Trophy className="w-16 h-16 text-muted-foreground mx-auto mb-4 opacity-50" />
        <p className="text-muted-foreground">
          No author data available yet. Check back soon!
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {authors.map((author, index) => (
        <LeaderboardAuthorCard
          key={author.author_id}
          author={author}
          rank={index + 1}
          period={period}
        />
      ))}
    </div>
  );
}
