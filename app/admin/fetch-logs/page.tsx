'use client';

import { useEffect, useState } from 'react';
import { Loader2, RefreshCw, AlertCircle, CheckCircle, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';

interface FetchLog {
  id: string;
  job_type: string;
  status: 'pending' | 'running' | 'success' | 'error';
  started_at: string;
  completed_at: string | null;
  papers_processed: number;
  papers_created: number;
  papers_updated: number;
  papers_skipped: number;
  error_message: string | null;
  details: Record<string, any> | null;
  duration_seconds: number | null;
  created_at: string;
}

const statusColors = {
  pending: 'bg-gray-100 text-gray-800',
  running: 'bg-blue-100 text-blue-800',
  success: 'bg-green-100 text-green-800',
  error: 'bg-red-100 text-red-800',
};

const statusIcons = {
  pending: <Clock className="h-4 w-4" />,
  running: <Loader2 className="h-4 w-4 animate-spin" />,
  success: <CheckCircle className="h-4 w-4" />,
  error: <AlertCircle className="h-4 w-4" />,
};

export default function FetchLogsPage() {
  const [logs, setLogs] = useState<FetchLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [selectedJobType, setSelectedJobType] = useState<string | null>(null);
  const { showToast } = useToast();

  const fetchLogs = async () => {
    try {
      setLoading(true);
      const url = selectedJobType
        ? `/api/admin/fetch-logs?job_type=${selectedJobType}&limit=100`
        : '/api/admin/fetch-logs?limit=100';

      const response = await fetch(url);

      if (!response.ok) {
        throw new Error('Failed to fetch logs');
      }

      const data = await response.json();
      setLogs(data.logs || []);
    } catch (error: any) {
      console.error('Error fetching logs:', error);
      showToast({
        message: 'Failed to load fetch logs',
        type: 'error',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [selectedJobType]);

  useEffect(() => {
    if (!autoRefresh) return;

    const interval = setInterval(() => {
      fetchLogs();
    }, 30000); // Refresh every 30 seconds

    return () => clearInterval(interval);
  }, [autoRefresh, selectedJobType]);

  const jobTypes = Array.from(new Set(logs.map(log => log.job_type)));
  const runningJobs = logs.filter(log => log.status === 'running');

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-3xl font-bold">Fetch Logs</h2>
          <p className="text-muted-foreground mt-2">
            Monitor paper fetching sessions, background jobs, and their outcomes
          </p>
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
          <Button variant="outline" size="sm" onClick={fetchLogs} disabled={loading}>
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            Refresh
          </Button>
        </div>
      </div>

      {/* Running Jobs Alert */}
      {runningJobs.length > 0 && (
        <div className="border border-blue-200 rounded-lg p-4 bg-blue-50">
          <div className="flex items-start gap-3">
            <Loader2 className="h-5 w-5 text-blue-600 animate-spin flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-blue-900">
                {runningJobs.length} Job{runningJobs.length !== 1 ? 's' : ''} Running
              </h3>
              <p className="text-sm text-blue-700 mt-1">
                {runningJobs.map(job => `${job.job_type}`).join(', ')}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Filter by Job Type */}
      <div className="flex gap-2 flex-wrap">
        <Button
          variant={selectedJobType === null ? 'default' : 'outline'}
          size="sm"
          onClick={() => setSelectedJobType(null)}
        >
          All Jobs
        </Button>
        {jobTypes.map(jobType => (
          <Button
            key={jobType}
            variant={selectedJobType === jobType ? 'default' : 'outline'}
            size="sm"
            onClick={() => setSelectedJobType(jobType)}
          >
            {jobType}
          </Button>
        ))}
      </div>

      {/* Logs Table */}
      <div className="border border-border rounded-lg overflow-hidden bg-card">
        <table className="w-full">
          <thead>
            <tr className="border-b border-border bg-muted/50">
              <th className="text-left p-4 text-sm font-medium">Job Type</th>
              <th className="text-left p-4 text-sm font-medium">Status</th>
              <th className="text-left p-4 text-sm font-medium">Started</th>
              <th className="text-center p-4 text-sm font-medium">Papers</th>
              <th className="text-right p-4 text-sm font-medium">Duration</th>
            </tr>
          </thead>
          <tbody>
            {logs.length === 0 ? (
              <tr>
                <td colSpan={5} className="text-center p-8 text-muted-foreground">
                  {loading ? 'Loading logs...' : 'No logs found'}
                </td>
              </tr>
            ) : (
              logs.map(log => (
                <tr key={log.id} className="border-b border-border hover:bg-muted/30 transition-colors">
                  {/* Job Type */}
                  <td className="p-4">
                    <div className="font-medium text-sm">{log.job_type}</div>
                    <div className="text-xs text-muted-foreground mt-1">
                      {new Date(log.created_at).toLocaleString()}
                    </div>
                  </td>

                  {/* Status */}
                  <td className="p-4">
                    <div className={`inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full text-xs font-medium ${statusColors[log.status]}`}>
                      {statusIcons[log.status]}
                      {log.status.charAt(0).toUpperCase() + log.status.slice(1)}
                    </div>
                  </td>

                  {/* Started */}
                  <td className="p-4 text-sm">
                    {new Date(log.started_at).toLocaleTimeString()}
                  </td>

                  {/* Papers Stats */}
                  <td className="p-4 text-center text-sm">
                    <div className="space-y-1">
                      <div className="text-foreground font-semibold">{log.papers_processed}</div>
                      <div className="text-xs text-muted-foreground">
                        {log.papers_created > 0 && <span>+{log.papers_created} </span>}
                        {log.papers_updated > 0 && <span>↻{log.papers_updated}</span>}
                      </div>
                    </div>
                  </td>

                  {/* Duration */}
                  <td className="p-4 text-right text-sm">
                    {log.duration_seconds !== null ? (
                      <div className="text-foreground">
                        {log.duration_seconds}s
                      </div>
                    ) : log.status === 'running' ? (
                      <div className="text-blue-600">In progress...</div>
                    ) : (
                      <div className="text-muted-foreground">-</div>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Log Details */}
      {logs.length > 0 && (
        <div className="space-y-4">
          <h3 className="text-lg font-semibold">Recent Errors</h3>
          <div className="space-y-2">
            {logs
              .filter(log => log.status === 'error' && log.error_message)
              .slice(0, 5)
              .map(log => (
                <div key={log.id} className="border border-red-200 rounded-lg p-4 bg-red-50">
                  <div className="flex items-start gap-3">
                    <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
                    <div className="flex-1">
                      <h4 className="font-medium text-red-900">{log.job_type}</h4>
                      <p className="text-sm text-red-800 mt-1">{log.error_message}</p>
                      <p className="text-xs text-red-700 mt-2">
                        {new Date(log.created_at).toLocaleString()}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            {logs.filter(log => log.status === 'error').length === 0 && (
              <p className="text-muted-foreground text-sm">No recent errors</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
