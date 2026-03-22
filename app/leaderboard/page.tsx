import { Metadata } from "next";
import { Suspense } from "react";
import {
  TrendingUp,
  Flame,
  Bookmark,
  Trophy,
  ArrowUpRight,
  Percent,
} from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import LeaderboardFilters from "@/components/leaderboard-stats/LeaderboardFilters";
import LeaderboardAuthorCard from "@/components/leaderboard-stats/LeaderboardAuthorCard";
import RisingBadge from "@/components/shared-ui/RisingBadge";
import { getAdminClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Leaderboard — Trending Research Papers",
  description:
    "Discover the most popular and trending research papers in the PaperSwipe community. See which papers researchers are saving, bookmarking, and reading right now.",
  alternates: {
    canonical: "/leaderboard",
  },
  openGraph: {
    title: "Leaderboard — Trending Research Papers | PaperSwipe",
    description:
      "See which research papers are trending in the PaperSwipe community right now.",
    url: "https://paperswipe.co/leaderboard",
    type: "website",
  },
};

// Revalidate every hour (3600 seconds)
export const revalidate = 3600;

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

interface PageProps {
  searchParams: Promise<{
    view?: string;
    period?: string;
    field?: string;
  }>;
}

async function getLeaderboardData(
  view: string,
  period: string,
  field: string | null,
) {
  const supabase = getAdminClient();

  // Get available fields
  const { data: fields } = await supabase
    .from("fields")
    .select("id, display_name, domain_id")
    .order("display_name");

  // Get stats based on view
  let leaderboard: PaperStats[] = [];
  let rising: RisingPaper[] = [];
  let authors: Author[] = [];
  let stats: LeaderboardStats = {
    totalPapers: 0,
    totalSaves: 0,
    totalBookmarks: 0,
    totalSkips: 0,
    totalInteractions: 0,
  };

  if (view === "authors") {
    const orderColumn =
      period === "week"
        ? "weekly_saves"
        : period === "month"
          ? "monthly_saves"
          : "total_saves";
    const { data } = await supabase
      .from("author_leaderboard_stats")
      .select("*")
      .order(orderColumn, { ascending: false })
      .limit(50);

    authors =
      data?.map((item: any) => ({
        author_id: item.author_id,
        display_name: item.display_name,
        total_saves: item.total_saves,
        total_papers_saved: item.total_papers_saved,
        weekly_saves: item.weekly_saves,
        monthly_saves: item.monthly_saves,
        saves_for_period:
          period === "week"
            ? item.weekly_saves
            : period === "month"
              ? item.monthly_saves
              : item.total_saves,
      })) || [];
  } else if (view === "rising") {
    let query = supabase
      .from("work_stats")
      .select(
        `
        work_id,
        hot_count,
        bookmark_count,
        weekly_hot_count,
        weekly_bookmark_count,
        prev_week_positive_count,
        primary_field_id,
        works!inner(
          id,
          title,
          publication_date,
          pdf_url,
          openalex_data
        )
      `,
      )
      .gte("weekly_hot_count", 3)
      .order("weekly_hot_count", { ascending: false })
      .limit(200);

    if (field) {
      query = query.eq("primary_field_id", field);
    }

    const { data } = await query;

    rising =
      data
        ?.map((item: any) => {
          const thisWeek =
            (item.weekly_hot_count || 0) + (item.weekly_bookmark_count || 0);
          const prevWeek = item.prev_week_positive_count || 0;
          const growthRate =
            prevWeek > 0
              ? (thisWeek - prevWeek) / prevWeek
              : thisWeek > 0
                ? 1
                : 0;

          const authors =
            item.works?.openalex_data?.authorships
              ?.map((a: any) => a.author?.display_name)
              .filter(Boolean)
              .slice(0, 5) || [];

          const fieldInfo = fields?.find(
            (f: any) => f.id === item.primary_field_id,
          );

          return {
            work_id: item.work_id,
            title: item.works?.title,
            authors,
            publication_date: item.works?.publication_date,
            pdf_url: item.works?.pdf_url,
            hot_count: item.hot_count,
            bookmark_count: item.bookmark_count,
            skip_count: 0,
            positive_count: thisWeek,
            popularity_score: 0,
            save_rate: null,
            last_hot_at: null,
            this_week_count: thisWeek,
            prev_week_count: prevWeek,
            growth_rate: growthRate,
            field: fieldInfo
              ? { id: fieldInfo.id, display_name: fieldInfo.display_name }
              : null,
          };
        })
        .filter(
          (p: any) =>
            p.growth_rate >= 0.5 ||
            (p.prev_week_count === 0 && p.this_week_count >= 5),
        )
        .sort((a: any, b: any) => b.growth_rate - a.growth_rate)
        .slice(0, 50) || [];
  } else {
    // Papers view
    const orderColumn =
      period === "week"
        ? "weekly_hot_count"
        : period === "month"
          ? "monthly_hot_count"
          : "hot_count";

    let query = supabase
      .from("work_stats")
      .select(
        `
        work_id,
        hot_count,
        bookmark_count,
        skip_count,
        popularity_score,
        last_hot_at,
        weekly_hot_count,
        weekly_bookmark_count,
        monthly_hot_count,
        monthly_bookmark_count,
        primary_field_id,
        works!inner(
          id,
          title,
          publication_date,
          pdf_url,
          openalex_data
        )
      `,
      )
      .order(orderColumn, { ascending: false })
      .limit(100);

    if (field) {
      query = query.eq("primary_field_id", field);
    }

    const { data } = await query;

    leaderboard =
      data
        ?.map((item: any) => {
          const positiveCount =
            period === "week"
              ? (item.weekly_hot_count || 0) + (item.weekly_bookmark_count || 0)
              : period === "month"
                ? (item.monthly_hot_count || 0) +
                  (item.monthly_bookmark_count || 0)
                : (item.hot_count || 0) + (item.bookmark_count || 0);

          const totalInteractions =
            (item.hot_count || 0) + (item.skip_count || 0);
          const saveRate =
            totalInteractions >= 10 ? item.hot_count / totalInteractions : null;

          const authors =
            item.works?.openalex_data?.authorships
              ?.map((a: any) => a.author?.display_name)
              .filter(Boolean)
              .slice(0, 5) || [];

          const fieldInfo = fields?.find(
            (f: any) => f.id === item.primary_field_id,
          );

          return {
            work_id: item.work_id,
            title: item.works?.title,
            authors,
            publication_date: item.works?.publication_date,
            pdf_url: item.works?.pdf_url,
            hot_count: item.hot_count,
            bookmark_count: item.bookmark_count,
            skip_count: item.skip_count,
            positive_count: positiveCount,
            popularity_score: item.popularity_score,
            save_rate: saveRate,
            last_hot_at: item.last_hot_at,
            field: fieldInfo
              ? { id: fieldInfo.id, display_name: fieldInfo.display_name }
              : null,
          };
        })
        .sort((a: any, b: any) => b.positive_count - a.positive_count)
        .slice(0, 50) || [];
  }

  // Get global stats - select only the columns needed for the current period
  const statsColumns =
    period === "week"
      ? "weekly_hot_count, weekly_bookmark_count, weekly_skip_count"
      : period === "month"
        ? "monthly_hot_count, monthly_bookmark_count, monthly_skip_count"
        : "hot_count, bookmark_count, skip_count";

  let statsQuery = supabase
    .from("work_stats")
    .select(field ? `${statsColumns}, primary_field_id` : statsColumns);
  if (field) {
    statsQuery = statsQuery.eq("primary_field_id", field);
  }
  const { data: statsData } = await statsQuery;

  if (statsData && statsData.length > 0) {
    if (period === "week") {
      stats = {
        totalPapers: statsData.length,
        totalSaves: statsData.reduce(
          (sum: number, s: any) => sum + (s.weekly_hot_count || 0),
          0,
        ),
        totalBookmarks: statsData.reduce(
          (sum: number, s: any) => sum + (s.weekly_bookmark_count || 0),
          0,
        ),
        totalSkips: statsData.reduce(
          (sum: number, s: any) => sum + (s.weekly_skip_count || 0),
          0,
        ),
        totalInteractions: 0,
      };
    } else if (period === "month") {
      stats = {
        totalPapers: statsData.length,
        totalSaves: statsData.reduce(
          (sum: number, s: any) => sum + (s.monthly_hot_count || 0),
          0,
        ),
        totalBookmarks: statsData.reduce(
          (sum: number, s: any) => sum + (s.monthly_bookmark_count || 0),
          0,
        ),
        totalSkips: statsData.reduce(
          (sum: number, s: any) => sum + (s.monthly_skip_count || 0),
          0,
        ),
        totalInteractions: 0,
      };
    } else {
      stats = {
        totalPapers: statsData.length,
        totalSaves: statsData.reduce(
          (sum: number, s: any) => sum + (s.hot_count || 0),
          0,
        ),
        totalBookmarks: statsData.reduce(
          (sum: number, s: any) => sum + (s.bookmark_count || 0),
          0,
        ),
        totalSkips: statsData.reduce(
          (sum: number, s: any) => sum + (s.skip_count || 0),
          0,
        ),
        totalInteractions: 0,
      };
    }
    stats.totalInteractions =
      stats.totalSaves + stats.totalBookmarks + stats.totalSkips;
  }

  return { leaderboard, rising, authors, stats, fields: fields || [] };
}

export default async function LeaderboardPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const view = params.view || "papers";
  const period = params.period || "all";
  const field = params.field || null;

  const { leaderboard, rising, authors, stats, fields } =
    await getLeaderboardData(view, period, field);

  const periodLabel =
    period === "week"
      ? "This Week"
      : period === "month"
        ? "This Month"
        : "All Time";

  const formatNumber = (num: number) => {
    if (num >= 1000) {
      return `${(num / 1000).toFixed(1)}k`;
    }
    return num.toString();
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-teal-100 to-emerald-100 dark:from-teal-900/30 dark:to-emerald-900/30 rounded-full text-teal-700 dark:text-teal-300 text-sm font-semibold mb-4">
            <Trophy className="w-4 h-4" />
            Community Favorites
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold mb-4 bg-gradient-to-r from-primary to-teal-600 bg-clip-text text-transparent">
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
              <div className="text-sm text-muted-foreground">
                Papers Tracked
              </div>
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
              <div className="text-2xl font-bold text-teal-600 dark:text-teal-400">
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
          <Suspense
            fallback={
              <div className="h-32 flex items-center justify-center">
                <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              </div>
            }
          >
            <LeaderboardFilters
              view={view}
              period={period}
              field={field}
              fields={fields}
            />
          </Suspense>
        </div>

        {/* Content */}
        {view === "papers" ? (
          <PapersView papers={leaderboard} />
        ) : view === "rising" ? (
          <RisingView papers={rising} />
        ) : view === "authors" ? (
          <AuthorsView authors={authors} period={period} />
        ) : null}

        {/* CTA */}
        <div className="mt-12 text-center bg-gradient-to-br from-teal-50 to-emerald-50 dark:from-teal-900/20 dark:to-emerald-900/20 rounded-2xl p-8 border border-teal-200 dark:border-teal-800">
          <h2 className="text-2xl font-bold mb-3">
            Want to discover more papers?
          </h2>
          <p className="text-muted-foreground mb-6 max-w-xl mx-auto">
            Start swiping through papers and find your next research
            breakthrough
          </p>
          <Link href="/console/deck">
            <Button
              size="lg"
              className="bg-gradient-to-r from-teal-600 to-emerald-500 hover:from-teal-700 hover:to-emerald-600"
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

// Papers View Component
function PapersView({ papers }: { papers: PaperStats[] }) {
  const getRankColor = (rank: number) => {
    if (rank === 1) return "from-yellow-400 to-yellow-600";
    if (rank === 2) return "from-gray-300 to-gray-400";
    if (rank === 3) return "from-orange-400 to-orange-600";
    return "from-slate-200 to-slate-300";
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

  if (papers.length === 0) {
    return (
      <div className="text-center py-12">
        <Trophy className="w-16 h-16 text-muted-foreground mx-auto mb-4 opacity-50" />
        <p className="text-muted-foreground">
          No papers in the leaderboard yet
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
                    rank,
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
                  {item.authors.slice(0, 3).join(", ")}
                  {item.authors.length > 3 && " et al."}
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
                      {item.field?.display_name || "Unknown"} •{" "}
                      {item.publication_date
                        ? new Date(item.publication_date).getFullYear()
                        : ""}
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
function RisingView({ papers }: { papers: RisingPaper[] }) {
  const getRankColor = (rank: number) => {
    if (rank === 1) return "from-yellow-400 to-yellow-600";
    if (rank === 2) return "from-gray-300 to-gray-400";
    if (rank === 3) return "from-orange-400 to-orange-600";
    return "from-slate-200 to-slate-300";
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
                    rank,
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
                  {item.authors.slice(0, 3).join(", ")}
                  {item.authors.length > 3 && " et al."}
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
                      {item.field?.display_name || "Unknown"}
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
