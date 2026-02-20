'use client';

import { Trophy, User, FileText } from 'lucide-react';
import Link from 'next/link';

interface Author {
  author_id: string;
  display_name: string;
  total_saves: number;
  total_papers_saved: number;
  weekly_saves: number;
  monthly_saves: number;
  saves_for_period: number;
}

interface LeaderboardAuthorCardProps {
  author: Author;
  rank: number;
  period: string;
}

export default function LeaderboardAuthorCard({
  author,
  rank,
  period,
}: LeaderboardAuthorCardProps) {
  const getRankColor = (r: number) => {
    if (r === 1) return 'from-yellow-400 to-yellow-600';
    if (r === 2) return 'from-gray-300 to-gray-400';
    if (r === 3) return 'from-orange-400 to-orange-600';
    return 'from-slate-200 to-slate-300';
  };

  const getRankIcon = (r: number) => {
    if (r <= 3) {
      return <Trophy className="w-5 h-5 text-white" />;
    }
    return (
      <span className="text-slate-700 dark:text-slate-300 font-bold">{r}</span>
    );
  };

  const periodLabel =
    period === 'week' ? 'this week' : period === 'month' ? 'this month' : 'all time';

  return (
    <div className="bg-card border border-border rounded-xl p-4 sm:p-6 hover:shadow-lg transition-shadow">
      <div className="flex gap-4 items-center">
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

        {/* Author Info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <User className="w-4 h-4 text-muted-foreground" />
            <Link
              href={`/author/${author.author_id}`}
              className="text-lg font-semibold text-foreground hover:text-primary transition-colors truncate"
            >
              {author.display_name}
            </Link>
          </div>

          {/* Stats */}
          <div className="flex flex-wrap gap-3 sm:gap-4 text-sm">
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-orange-500">
                {author.saves_for_period}
              </span>
              <span className="text-muted-foreground">saves {periodLabel}</span>
            </div>
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <FileText className="w-4 h-4" />
              <span>{author.total_papers_saved} papers</span>
            </div>
          </div>
        </div>

        {/* Total Saves Badge */}
        <div className="flex-shrink-0 hidden sm:block">
          <div className="px-4 py-2 bg-gradient-to-r from-orange-100 to-red-100 dark:from-orange-900/30 dark:to-red-900/30 rounded-lg text-center">
            <div className="text-xl font-bold text-orange-600 dark:text-orange-400">
              {author.total_saves}
            </div>
            <div className="text-xs text-muted-foreground">total saves</div>
          </div>
        </div>
      </div>
    </div>
  );
}
