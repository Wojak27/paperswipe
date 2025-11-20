'use client';

import { useState, useEffect } from 'react';
import { TrendingUp, Flame, Bookmark, Clock, Trophy, ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';

interface PaperStats {
  paper_id: string;
  hot_count: number;
  bookmark_count: number;
  skip_count: number;
  popularity_score: number;
  last_hot_at: string | null;
  paper: {
    id: string;
    title: string;
    authors: string[];
    abstract: string;
    categories: string[];
    published_at: string;
    abs_url: string;
    pdf_url: string;
  };
}

interface LeaderboardStats {
  totalPapers: number;
  totalHots: number;
  totalBookmarks: number;
  totalSkips: number;
  totalInteractions: number;
}

type MetricType = 'popularity' | 'hot' | 'bookmark' | 'recent';

export default function LeaderboardPage() {
  const [metric, setMetric] = useState<MetricType>('popularity');
  const [leaderboard, setLeaderboard] = useState<PaperStats[]>([]);
  const [stats, setStats] = useState<LeaderboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchLeaderboard();
  }, [metric]);

  const fetchLeaderboard = async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/leaderboard?metric=${metric}&limit=50`);
      const data = await response.json();
      setLeaderboard(data.leaderboard || []);
      setStats(data.stats || null);
    } catch (error) {
      console.error('Error fetching leaderboard:', error);
    } finally {
      setLoading(false);
    }
  };

  const metrics = [
    { id: 'popularity' as MetricType, label: 'Trending', icon: TrendingUp, color: 'from-purple-500 to-pink-500' },
    { id: 'hot' as MetricType, label: 'Most Saved', icon: Flame, color: 'from-orange-500 to-red-500' },
    { id: 'bookmark' as MetricType, label: 'Most Bookmarked', icon: Bookmark, color: 'from-blue-500 to-indigo-500' },
    { id: 'recent' as MetricType, label: 'Recently Popular', icon: Clock, color: 'from-green-500 to-teal-500' },
  ];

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
    return <span className="text-slate-700 dark:text-slate-300 font-bold">{rank}</span>;
  };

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
              <div className="text-2xl font-bold text-foreground">{formatNumber(stats.totalPapers)}</div>
              <div className="text-sm text-muted-foreground">Papers Tracked</div>
            </div>
            <div className="bg-card border border-border rounded-xl p-4">
              <div className="text-2xl font-bold text-orange-600 dark:text-orange-400">{formatNumber(stats.totalHots)}</div>
              <div className="text-sm text-muted-foreground">Total Saves</div>
            </div>
            <div className="bg-card border border-border rounded-xl p-4">
              <div className="text-2xl font-bold text-blue-600 dark:text-blue-400">{formatNumber(stats.totalBookmarks)}</div>
              <div className="text-sm text-muted-foreground">Total Bookmarks</div>
            </div>
            <div className="bg-card border border-border rounded-xl p-4">
              <div className="text-2xl font-bold text-purple-600 dark:text-purple-400">{formatNumber(stats.totalInteractions)}</div>
              <div className="text-sm text-muted-foreground">Total Swipes</div>
            </div>
          </div>
        )}

        {/* Metric Selector */}
        <div className="flex flex-wrap gap-2 mb-8 justify-center">
          {metrics.map((m) => {
            const Icon = m.icon;
            const isActive = metric === m.id;
            return (
              <button
                key={m.id}
                onClick={() => setMetric(m.id)}
                className={`
                  flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-all
                  ${
                    isActive
                      ? `bg-gradient-to-r ${m.color} text-white shadow-lg`
                      : 'bg-card border border-border text-muted-foreground hover:bg-muted'
                  }
                `}
              >
                <Icon className="w-4 h-4" />
                {m.label}
              </button>
            );
          })}
        </div>

        {/* Leaderboard List */}
        {loading ? (
          <div className="text-center py-12">
            <div className="inline-block w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin mb-4"></div>
            <p className="text-muted-foreground">Loading leaderboard...</p>
          </div>
        ) : leaderboard.length === 0 ? (
          <div className="text-center py-12">
            <Trophy className="w-16 h-16 text-muted-foreground mx-auto mb-4 opacity-50" />
            <p className="text-muted-foreground">No papers in the leaderboard yet</p>
          </div>
        ) : (
          <div className="space-y-3">
            {leaderboard.map((item, index) => {
              const rank = index + 1;
              const metricValue =
                metric === 'hot'
                  ? item.hot_count
                  : metric === 'bookmark'
                  ? item.bookmark_count
                  : metric === 'recent'
                  ? item.last_hot_at
                  : item.popularity_score;

              return (
                <div
                  key={item.paper_id}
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
                        {item.paper.title}
                      </h3>
                      <p className="text-sm text-muted-foreground mb-3 line-clamp-2">
                        {item.paper.authors.slice(0, 3).join(', ')}
                        {item.paper.authors.length > 3 && ' et al.'}
                      </p>

                      {/* Stats */}
                      <div className="flex flex-wrap gap-3 sm:gap-4 text-sm">
                        <div className="flex items-center gap-1.5">
                          <Flame className="w-4 h-4 text-orange-500" />
                          <span className="font-medium">{item.hot_count}</span>
                          <span className="text-muted-foreground hidden sm:inline">saves</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Bookmark className="w-4 h-4 text-blue-500" />
                          <span className="font-medium">{item.bookmark_count}</span>
                          <span className="text-muted-foreground hidden sm:inline">bookmarks</span>
                        </div>
                        {metric === 'popularity' && (
                          <div className="flex items-center gap-1.5">
                            <TrendingUp className="w-4 h-4 text-purple-500" />
                            <span className="font-medium">{item.popularity_score.toFixed(1)}</span>
                            <span className="text-muted-foreground hidden sm:inline">score</span>
                          </div>
                        )}
                        <div className="flex items-center gap-1.5 text-muted-foreground">
                          <span className="text-xs">
                            {item.paper.categories[0]} • {new Date(item.paper.published_at).getFullYear()}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* View Button */}
                    <div className="flex-shrink-0 hidden sm:flex items-center">
                      <a
                        href={item.paper.abs_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2 bg-primary/10 hover:bg-primary/20 text-primary rounded-lg transition-colors font-medium"
                      >
                        View
                        <ArrowUpRight className="w-4 h-4" />
                      </a>
                    </div>
                  </div>

                  {/* Mobile View Button */}
                  <div className="mt-3 sm:hidden">
                    <a
                      href={item.paper.abs_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-primary/10 hover:bg-primary/20 text-primary rounded-lg transition-colors font-medium"
                    >
                      View on arXiv
                      <ArrowUpRight className="w-4 h-4" />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* CTA */}
        <div className="mt-12 text-center bg-gradient-to-br from-purple-50 to-blue-50 dark:from-purple-900/20 dark:to-blue-900/20 rounded-2xl p-8 border border-purple-200 dark:border-purple-800">
          <h2 className="text-2xl font-bold mb-3">Want to discover more papers?</h2>
          <p className="text-muted-foreground mb-6 max-w-xl mx-auto">
            Start swiping through papers and find your next research breakthrough
          </p>
          <Link href="/deck">
            <Button size="lg" className="bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700">
              Start Swiping
              <ArrowUpRight className="ml-2 h-5 w-5" />
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
