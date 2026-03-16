'use client';

import { useEffect, useState } from 'react';
import { RefreshCw, Play, Trash2, Clock, CheckCircle, XCircle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';

interface CronJobLog {
  jobName: string;
  startTime: string;
  endTime?: string;
  status: 'started' | 'success' | 'error';
  duration?: number;
  details?: Record<string, any>;
  error?: string;
  errorStack?: string;
}

const AVAILABLE_JOBS = [
  { id: 'ingest', name: 'Ingest Papers', description: 'Fetch recent papers from arXiv' },
  { id: 'ingest-biorxiv', name: 'Ingest bioRxiv', description: 'Fetch recent papers from bioRxiv' },
  { id: 'ingest-medrxiv', name: 'Ingest medRxiv', description: 'Fetch recent papers from medRxiv' },
  { id: 'generate-slates', name: 'Generate Slates', description: 'Pre-compute personalized feeds' },
  { id: 'generate-embeddings', name: 'Generate Embeddings', description: 'Create vector embeddings' },
  { id: 'update-stats', name: 'Update Stats', description: 'Update paper statistics' },
];

export default function CronJobsPage() {
  const [logs, setLogs] = useState<CronJobLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [triggering, setTriggering] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const { showToast } = useToast();

  useEffect(() => {
    fetchLogs();
  }, []);

  // Auto-refresh every 30 seconds
  useEffect(() => {
    if (!autoRefresh) return;

    const interval = setInterval(() => {
      fetchLogs();
    }, 30000);

    return () => clearInterval(interval);
  }, [autoRefresh]);

  const fetchLogs = async () => {
    try {
      const response = await fetch('/api/admin/cron-logs');
      if (response.ok) {
        const data = await response.json();
        setLogs(data.logs || []);
      }
    } catch (error) {
      console.error('Error fetching logs:', error);
    } finally {
      setLoading(false);
    }
  };

  const triggerJob = async (jobId: string) => {
    setTriggering(jobId);
    try {
      const response = await fetch('/api/admin/cron-trigger', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ job: jobId }),
      });

      if (response.ok) {
        showToast({ message: `Job "${jobId}" triggered successfully`, type: 'success' });
        // Refresh logs after a short delay
        setTimeout(() => fetchLogs(), 2000);
      } else if (response.status === 503) {
        // Service temporarily unavailable - likely the job endpoint is not deployed yet or the route is not available
        showToast({
          message: `Job "${jobId}" returned Service Unavailable (503). The endpoint may not be deployed or available yet.`,
          type: 'error'
        });
      } else {
        const error = await response.json().catch(() => ({ error: 'Unknown error' }));
        showToast({ message: error.error || `Failed to trigger job (${response.status})`, type: 'error' });
      }
    } catch (error) {
      console.error('Error triggering job:', error);
      showToast({ message: 'Network error: Failed to trigger job', type: 'error' });
    } finally {
      setTriggering(null);
    }
  };

  const clearLogs = async () => {
    if (!confirm('Are you sure you want to clear all cron job logs?')) return;

    try {
      const response = await fetch('/api/admin/cron-logs', {
        method: 'DELETE',
      });

      if (response.ok) {
        showToast({ message: 'Logs cleared successfully', type: 'success' });
        setLogs([]);
      } else {
        showToast({ message: 'Failed to clear logs', type: 'error' });
      }
    } catch (error) {
      console.error('Error clearing logs:', error);
      showToast({ message: 'Failed to clear logs', type: 'error' });
    }
  };

  const formatDate = (isoString: string) => {
    const date = new Date(isoString);
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'success':
        return <CheckCircle className="h-4 w-4 text-green-500" />;
      case 'error':
        return <XCircle className="h-4 w-4 text-red-500" />;
      case 'started':
        return <Clock className="h-4 w-4 text-blue-500" />;
      default:
        return <Clock className="h-4 w-4 text-gray-500" />;
    }
  };

  if (loading) {
    return <div className="text-center py-12">Loading...</div>;
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold">Cron Jobs</h2>
          <p className="text-muted-foreground mt-2">Monitor and debug scheduled tasks</p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setAutoRefresh(!autoRefresh)}
            className="gap-2"
          >
            <RefreshCw className={`h-4 w-4 ${autoRefresh ? 'animate-spin' : ''}`} />
            {autoRefresh ? 'Auto-refresh: ON' : 'Auto-refresh: OFF'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={fetchLogs}
            className="gap-2"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onClick={clearLogs}
            className="gap-2"
          >
            <Trash2 className="h-4 w-4" />
            Clear Logs
          </Button>
        </div>
      </div>

      {/* Manual Triggers */}
      <div className="border border-border rounded-lg p-6 bg-card">
        <h3 className="text-lg font-semibold mb-4">Manual Triggers</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {AVAILABLE_JOBS.map((job) => (
            <div key={job.id} className="border border-border rounded-lg p-4 space-y-2">
              <h4 className="font-medium text-sm">{job.name}</h4>
              <p className="text-xs text-muted-foreground">{job.description}</p>
              <Button
                size="sm"
                onClick={() => triggerJob(job.id)}
                disabled={triggering !== null}
                className="w-full gap-2"
              >
                {triggering === job.id ? (
                  <>
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Triggering...
                  </>
                ) : (
                  <>
                    <Play className="h-3 w-3" />
                    Trigger
                  </>
                )}
              </Button>
            </div>
          ))}
        </div>
      </div>

      {/* Logs Table */}
      <div className="border border-border rounded-lg overflow-hidden bg-card">
        <div className="p-4 border-b border-border">
          <h3 className="text-lg font-semibold">Recent Executions</h3>
          <p className="text-sm text-muted-foreground mt-1">
            {logs.length} log entries (most recent first)
          </p>
        </div>

        {logs.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground">
            No cron job executions yet
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-secondary/50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Job Name
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Start Time
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Duration
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Details
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {logs.map((log, index) => (
                  <tr key={index} className="hover:bg-secondary/30 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {getStatusIcon(log.status)}
                        <span className="text-sm font-medium capitalize">{log.status}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm font-mono">{log.jobName}</td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">
                      {formatDate(log.startTime)}
                    </td>
                    <td className="px-4 py-3 text-sm">
                      {log.duration ? `${log.duration}ms` : '-'}
                    </td>
                    <td className="px-4 py-3">
                      {log.error ? (
                        <details className="cursor-pointer">
                          <summary className="text-sm text-red-500 hover:text-red-600">
                            Error: {log.error}
                          </summary>
                          {log.errorStack && (
                            <pre className="mt-2 text-xs bg-secondary/50 p-2 rounded overflow-x-auto max-w-md">
                              {log.errorStack}
                            </pre>
                          )}
                        </details>
                      ) : log.details ? (
                        <details className="cursor-pointer">
                          <summary className="text-sm text-muted-foreground hover:text-foreground">
                            View details
                          </summary>
                          <pre className="mt-2 text-xs bg-secondary/50 p-2 rounded overflow-x-auto max-w-md">
                            {JSON.stringify(log.details, null, 2)}
                          </pre>
                        </details>
                      ) : (
                        <span className="text-sm text-muted-foreground">-</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
