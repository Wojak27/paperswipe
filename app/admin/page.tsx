'use client';

import { useEffect, useState } from 'react';
import { Users, Heart, Tag, TrendingUp } from 'lucide-react';

interface Stats {
  users: {
    total: number;
    pro: number;
    free: number;
    newLast7Days: number;
  };
  interactions: {
    total: number;
    hot: number;
    skip: number;
    bookmark: number;
    last7Days: number;
  };
  promoCodes: {
    total: number;
    active: number;
    totalRedemptions: number;
  };
}

export default function AdminDashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchStats();
  }, []);

  const fetchStats = async () => {
    try {
      const response = await fetch('/api/admin/stats');
      if (response.ok) {
        const data = await response.json();
        setStats(data);
      }
    } catch (error) {
      console.error('Error fetching stats:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <div className="text-center py-12">Loading...</div>;
  }

  if (!stats) {
    return <div className="text-center py-12 text-destructive">Failed to load stats</div>;
  }

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-3xl font-bold">Dashboard</h2>
        <p className="text-muted-foreground mt-2">Overview of PaperSwipe metrics</p>
      </div>

      {/* User Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Users"
          value={stats.users.total}
          icon={<Users className="h-5 w-5" />}
          subtitle={`${stats.users.newLast7Days} new (7d)`}
        />
        <StatCard
          title="Pro Users"
          value={stats.users.pro}
          icon={<TrendingUp className="h-5 w-5" />}
          subtitle={`${((stats.users.pro / stats.users.total) * 100).toFixed(1)}% of total`}
        />
        <StatCard
          title="Total Interactions"
          value={stats.interactions.total}
          icon={<Heart className="h-5 w-5" />}
          subtitle={`${stats.interactions.last7Days} (7d)`}
        />
        <StatCard
          title="Promo Codes"
          value={stats.promoCodes.active}
          icon={<Tag className="h-5 w-5" />}
          subtitle={`${stats.promoCodes.totalRedemptions} redeemed`}
        />
      </div>

      {/* Detailed Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="border border-border rounded-lg p-6 bg-card">
          <h3 className="text-lg font-semibold mb-4">User Distribution</h3>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Free Tier</span>
              <span className="text-sm font-medium">{stats.users.free} users</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Pro Tier</span>
              <span className="text-sm font-medium">{stats.users.pro} users</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">New (7 days)</span>
              <span className="text-sm font-medium">{stats.users.newLast7Days} users</span>
            </div>
          </div>
        </div>

        <div className="border border-border rounded-lg p-6 bg-card">
          <h3 className="text-lg font-semibold mb-4">Interaction Breakdown</h3>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Hot Swipes</span>
              <span className="text-sm font-medium">{stats.interactions.hot}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Skips</span>
              <span className="text-sm font-medium">{stats.interactions.skip}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Bookmarks</span>
              <span className="text-sm font-medium">{stats.interactions.bookmark}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({ title, value, icon, subtitle }: {
  title: string;
  value: number;
  icon: React.ReactNode;
  subtitle?: string;
}) {
  return (
    <div className="border border-border rounded-lg p-6 bg-card">
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm text-muted-foreground">{title}</span>
        <div className="text-muted-foreground">{icon}</div>
      </div>
      <div className="text-3xl font-bold">{value.toLocaleString()}</div>
      {subtitle && (
        <p className="text-xs text-muted-foreground mt-2">{subtitle}</p>
      )}
    </div>
  );
}
