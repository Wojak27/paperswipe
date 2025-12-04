'use client';

import { useEffect, useState } from 'react';
import { RefreshCw, Loader2, Database, BarChart3, PieChart as PieChartIcon, FileText, TrendingUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PaperStatsCard, ProgressCard } from '@/components/admin/PaperStatsCard';
import {
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  LineChart,
  Line,
} from 'recharts';
import type { PaperStats } from '@/app/api/admin/paper-stats/route';

const COLORS = ['#3b82f6', '#ef4444', '#10b981', '#f59e0b', '#8b5cf6'];

export default function PapersAdminPage() {
  const [stats, setStats] = useState<PaperStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);

  useEffect(() => {
    fetchStats();
  }, []);

  useEffect(() => {
    if (!autoRefresh) return;

    const interval = setInterval(() => {
      fetchStats();
    }, 30000); // Refresh every 30 seconds

    return () => clearInterval(interval);
  }, [autoRefresh]);

  const fetchStats = async () => {
    try {
      setLoading(true);
      const response = await fetch('/api/admin/paper-stats');

      if (!response.ok) {
        console.error('Failed to fetch stats:', response.statusText);
        return;
      }

      const data: PaperStats = await response.json();
      setStats(data);
      setLastRefresh(new Date());
    } catch (error) {
      console.error('Error fetching stats:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading && !stats) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="animate-spin mr-2" />
        <p>Loading paper statistics...</p>
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="space-y-8">
        <div>
          <h2 className="text-3xl font-bold">Paper Mapping Status</h2>
          <p className="text-muted-foreground mt-2">Failed to load statistics</p>
        </div>
        <Button onClick={fetchStats}>Retry</Button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-3xl font-bold">Paper Mapping Status</h2>
          <p className="text-muted-foreground mt-2">
            Real-time overview of paper database coverage and enrichment
          </p>
          {lastRefresh && (
            <p className="text-xs text-muted-foreground mt-2">
              Last refreshed: {lastRefresh.toLocaleTimeString()}
            </p>
          )}
        </div>

        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setAutoRefresh(!autoRefresh)}
            className={autoRefresh ? 'bg-green-50 border-green-200' : ''}
          >
            {autoRefresh ? '⚫' : '⚪'} Auto-refresh
          </Button>
          <Button variant="outline" size="sm" onClick={fetchStats} disabled={loading}>
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            Refresh
          </Button>
        </div>
      </div>

      {/* Overview Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <PaperStatsCard
          title="Total Papers"
          value={stats.overview.total.toLocaleString()}
          icon={<Database className="h-5 w-5" />}
          badge={{ label: 'Recent (7d)', value: stats.overview.recentCount }}
        />

        <PaperStatsCard
          title="Citation Coverage"
          value={`${stats.overview.citationCoverage}%`}
          subtitle={`${stats.overview.withCitations.toLocaleString()} of ${stats.overview.total.toLocaleString()}`}
          icon={<TrendingUp className="h-5 w-5" />}
          badge={{ label: 'Enriched', value: stats.overview.withCitations, color: 'green' }}
        />

        <PaperStatsCard
          title="Embedding Coverage"
          value={`${stats.overview.embeddingCoverage}%`}
          subtitle={`${stats.overview.withEmbeddings.toLocaleString()} papers`}
          icon={<FileText className="h-5 w-5" />}
          badge={{ label: 'Embedded', value: stats.overview.withEmbeddings, color: 'blue' }}
        />

        <PaperStatsCard
          title="Data Completeness"
          value={`${stats.dataQuality.totalPapers > 0 ? Math.round((stats.dataQuality.completeMetadata / stats.dataQuality.totalPapers) * 100) : 0}%`}
          subtitle={`${stats.dataQuality.completeMetadata.toLocaleString()} complete`}
          icon={<BarChart3 className="h-5 w-5" />}
          badge={{ label: 'Full metadata', value: stats.dataQuality.completeMetadata, color: 'orange' }}
        />
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Papers by Source */}
        <div className="border border-border rounded-lg p-6 bg-card">
          <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <BarChart3 className="h-5 w-5" />
            Papers by Source
          </h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={stats.bySource}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
              <XAxis dataKey="source" stroke="var(--color-muted-foreground)" />
              <YAxis stroke="var(--color-muted-foreground)" />
              <Tooltip />
              <Bar dataKey="count" fill="#3b82f6" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Citation Coverage */}
        <div className="border border-border rounded-lg p-6 bg-card">
          <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <PieChartIcon className="h-5 w-5" />
            Citation Coverage
          </h3>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                data={[
                  { name: 'With Citations', value: stats.overview.withCitations },
                  { name: 'Without Citations', value: stats.overview.total - stats.overview.withCitations },
                ]}
                cx="50%"
                cy="50%"
                labelLine={false}
                label={({ name, value }) => `${name}: ${value}`}
                outerRadius={80}
                fill="#8884d8"
                dataKey="value"
              >
                <Cell fill="#10b981" />
                <Cell fill="#ef4444" />
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </div>

        {/* Embedding Coverage */}
        <div className="border border-border rounded-lg p-6 bg-card">
          <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <PieChartIcon className="h-5 w-5" />
            Embedding Coverage
          </h3>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                data={[
                  { name: 'With Embeddings', value: stats.overview.withEmbeddings },
                  { name: 'Without Embeddings', value: stats.overview.total - stats.overview.withEmbeddings },
                ]}
                cx="50%"
                cy="50%"
                labelLine={false}
                label={({ name, value }) => `${name}: ${value}`}
                outerRadius={80}
                fill="#8884d8"
                dataKey="value"
              >
                <Cell fill="#3b82f6" />
                <Cell fill="#f59e0b" />
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </div>

        {/* Papers by Year */}
        {stats.byYear.length > 0 && (
          <div className="border border-border rounded-lg p-6 bg-card">
            <h3 className="text-lg font-semibold mb-4">Papers by Year</h3>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={stats.byYear}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                <XAxis dataKey="year" stroke="var(--color-muted-foreground)" />
                <YAxis stroke="var(--color-muted-foreground)" />
                <Tooltip />
                <Bar dataKey="count" fill="#8b5cf6" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Detailed Data Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top Venues */}
        {stats.byVenue.length > 0 && (
          <div className="border border-border rounded-lg overflow-hidden bg-card">
            <div className="p-6 border-b border-border">
              <h3 className="text-lg font-semibold">Top Venues</h3>
            </div>
            <table className="w-full">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th className="text-left p-4 text-sm font-medium">Venue</th>
                  <th className="text-right p-4 text-sm font-medium">Count</th>
                  <th className="text-right p-4 text-sm font-medium">Avg Citations</th>
                </tr>
              </thead>
              <tbody>
                {stats.byVenue.map((venue) => (
                  <tr key={venue.venue} className="border-b border-border hover:bg-muted/50 transition-colors">
                    <td className="p-4 text-sm">{venue.venue}</td>
                    <td className="text-right p-4 text-sm font-medium">{venue.count.toLocaleString()}</td>
                    <td className="text-right p-4 text-sm text-muted-foreground">{venue.avgCitations}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Citation Sources */}
        {stats.citationSources.length > 0 && (
          <div className="border border-border rounded-lg overflow-hidden bg-card">
            <div className="p-6 border-b border-border">
              <h3 className="text-lg font-semibold">Citation Sources</h3>
            </div>
            <table className="w-full">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th className="text-left p-4 text-sm font-medium">Source</th>
                  <th className="text-right p-4 text-sm font-medium">Count</th>
                  <th className="text-right p-4 text-sm font-medium">%</th>
                </tr>
              </thead>
              <tbody>
                {stats.citationSources.map((source) => (
                  <tr key={source.source} className="border-b border-border hover:bg-muted/50 transition-colors">
                    <td className="p-4 text-sm">{source.source}</td>
                    <td className="text-right p-4 text-sm font-medium">{source.count.toLocaleString()}</td>
                    <td className="text-right p-4 text-sm text-muted-foreground">
                      {Math.round((source.count / (stats.dataQuality.totalPapers || 1)) * 100)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Data Quality Summary */}
      <div className="border border-border rounded-lg p-6 bg-card">
        <h3 className="text-lg font-semibold mb-6">Data Quality Summary</h3>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <ProgressCard
            title="Complete Metadata"
            value={stats.dataQuality.completeMetadata}
            total={stats.dataQuality.totalPapers}
            subtitle="Papers with venue, year, citations, and S2 ID"
          />

          <ProgressCard
            title="With Citations"
            value={stats.overview.withCitations}
            total={stats.dataQuality.totalPapers}
            subtitle="Papers enriched with citation counts"
          />

          <ProgressCard
            title="With Embeddings"
            value={stats.overview.withEmbeddings}
            total={stats.dataQuality.totalPapers}
            subtitle="Papers with vector embeddings"
          />

          <ProgressCard
            title="With Venue Data"
            value={stats.dataQuality.totalPapers - stats.dataQuality.missingVenue}
            total={stats.dataQuality.totalPapers}
            subtitle="Papers with conference/journal venue"
          />
        </div>

        {/* Missing Data */}
        <div className="mt-6 pt-6 border-t border-border">
          <h4 className="text-sm font-medium mb-4">Missing Data Breakdown</h4>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-muted/50 rounded p-4">
              <p className="text-xs text-muted-foreground mb-1">Missing Venue</p>
              <p className="text-lg font-semibold text-red-500">{stats.dataQuality.missingVenue.toLocaleString()}</p>
              <p className="text-xs text-muted-foreground mt-1">
                {Math.round((stats.dataQuality.missingVenue / stats.dataQuality.totalPapers) * 100)}%
              </p>
            </div>

            <div className="bg-muted/50 rounded p-4">
              <p className="text-xs text-muted-foreground mb-1">Missing Year</p>
              <p className="text-lg font-semibold text-red-500">{stats.dataQuality.missingYear.toLocaleString()}</p>
              <p className="text-xs text-muted-foreground mt-1">
                {Math.round((stats.dataQuality.missingYear / stats.dataQuality.totalPapers) * 100)}%
              </p>
            </div>

            <div className="bg-muted/50 rounded p-4">
              <p className="text-xs text-muted-foreground mb-1">Missing Citations</p>
              <p className="text-lg font-semibold text-orange-500">
                {stats.dataQuality.missingCitations.toLocaleString()}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                {Math.round((stats.dataQuality.missingCitations / stats.dataQuality.totalPapers) * 100)}%
              </p>
            </div>

            <div className="bg-muted/50 rounded p-4">
              <p className="text-xs text-muted-foreground mb-1">Total Papers</p>
              <p className="text-lg font-semibold">{stats.dataQuality.totalPapers.toLocaleString()}</p>
              <p className="text-xs text-muted-foreground mt-1">100%</p>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Ingestion */}
      {stats.recentIngestion.length > 0 && (
        <div className="border border-border rounded-lg p-6 bg-card">
          <h3 className="text-lg font-semibold mb-4">Recent Ingestion (Last 30 Days)</h3>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={stats.recentIngestion}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
              <XAxis dataKey="date" stroke="var(--color-muted-foreground)" angle={-45} textAnchor="end" height={80} />
              <YAxis stroke="var(--color-muted-foreground)" />
              <Tooltip />
              <Line type="monotone" dataKey="count" stroke="#10b981" name="Papers Added" dot={{ fill: '#10b981' }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Footer Info */}
      <div className="text-xs text-muted-foreground p-4 bg-muted/50 rounded-lg">
        <p>
          Data updated every 30 seconds when auto-refresh is enabled. Last refresh:{' '}
          {lastRefresh?.toLocaleString() || 'Never'}
        </p>
      </div>
    </div>
  );
}
