'use client';

import { useState, useEffect } from 'react';
import { Bell, Plus, Trash2, Power, PowerOff, RefreshCw, ExternalLink } from 'lucide-react';
import { useRouter } from 'next/navigation';
import CreateAlertModal from './CreateAlertModal';

interface Alert {
  id: string;
  name: string;
  alert_type: 'keyword' | 'author' | 'category' | 'related_papers';
  config: any;
  is_active: boolean;
  created_at: string;
  last_checked_at?: string;
  papers_found_count: number;
}

interface AlertManagementSectionProps {
  currentTier: string;
}

export default function AlertManagementSection({ currentTier }: AlertManagementSectionProps) {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(true);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [processingAlertId, setProcessingAlertId] = useState<string | null>(null);
  const [regeneratingSlate, setRegeneratingSlate] = useState(false);
  const router = useRouter();

  const isPro = currentTier === 'pro' || currentTier === 'lifetime';
  const activeAlertCount = alerts.filter(a => a.is_active).length;
  const canCreateMore = isPro || activeAlertCount < 1;

  useEffect(() => {
    fetchAlerts();
  }, []);

  async function fetchAlerts() {
    try {
      const response = await fetch('/api/alerts');
      if (!response.ok) throw new Error('Failed to fetch alerts');

      const data = await response.json();
      setAlerts(data.alerts || []);
    } catch (err) {
      console.error('Error fetching alerts:', err);
      setError('Failed to load alerts');
    } finally {
      setLoading(false);
    }
  }

  async function toggleAlert(alertId: string, currentState: boolean) {
    try {
      const response = await fetch(`/api/alerts/${alertId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: !currentState }),
      });

      const data = await response.json();

      if (!response.ok) {
        if (response.status === 403) {
          alert(data.hint || 'Free tier limited to 1 active alert');
          return;
        }
        throw new Error(data.error || 'Failed to update alert');
      }

      // Update local state
      setAlerts(alerts.map(a =>
        a.id === alertId ? { ...a, is_active: !currentState } : a
      ));
    } catch (err) {
      console.error('Error toggling alert:', err);
      alert('Failed to update alert');
    }
  }

  async function deleteAlert(alertId: string, alertName: string) {
    if (!confirm(`Delete alert "${alertName}"? This cannot be undone.`)) {
      return;
    }

    try {
      const response = await fetch(`/api/alerts/${alertId}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error('Failed to delete alert');
      }

      setAlerts(alerts.filter(a => a.id !== alertId));
    } catch (err) {
      console.error('Error deleting alert:', err);
      alert('Failed to delete alert');
    }
  }

  async function processAlertNow(alertId: string) {
    setProcessingAlertId(alertId);

    try {
      const response = await fetch(`/api/alerts/${alertId}/process`, {
        method: 'POST',
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to process alert');
      }

      // Refresh alerts to show updated count
      await fetchAlerts();

      const totalFound = data.totalPapersFound || data.papersFound;
      const newQueued = data.newPapersQueued || data.papersQueued;

      if (newQueued > 0) {
        alert(`Found ${totalFound} total papers, ${newQueued} new! New papers will appear in your next slate.`);
      } else {
        alert(`Found ${totalFound} total papers, but all have already been seen. Click "View Papers" to see all matching papers.`);
      }
    } catch (err) {
      console.error('Error processing alert:', err);
      alert('Failed to process alert. The daily cron job will process it automatically.');
    } finally {
      setProcessingAlertId(null);
    }
  }

  function viewAlertPapers(alertId: string) {
    // Navigate to a filtered view of papers from this alert
    router.push(`/alerts/${alertId}/papers`);
  }

  async function regenerateSlate() {
    setRegeneratingSlate(true);
    try {
      const response = await fetch('/api/debug/regenerate-slate', {
        method: 'DELETE',
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to regenerate slate');
      }

      alert(`Slate regenerated! ${data.slates?.map((s: any) => `${s.mode}: ${s.paperCount} papers`).join(', ')}`);
      router.push('/'); // Navigate to home to see the new slate
    } catch (err) {
      console.error('Error regenerating slate:', err);
      alert('Failed to regenerate slate');
    } finally {
      setRegeneratingSlate(false);
    }
  }

  function getAlertTypeLabel(type: string): string {
    const labels: Record<string, string> = {
      keyword: 'Keyword',
      author: 'Author',
      category: 'Category',
      related_papers: 'Related Papers',
    };
    return labels[type] || type;
  }

  function getAlertDescription(alert: Alert): string {
    switch (alert.alert_type) {
      case 'keyword':
        return alert.config.query || 'No query';
      case 'author':
        return alert.config.author_name || 'No author';
      case 'category':
        return alert.config.categories?.join(', ') || 'No categories';
      case 'related_papers':
        return alert.config.seed_paper_title || alert.config.seed_paper_id || 'Unknown paper';
      default:
        return 'Unknown configuration';
    }
  }

  if (loading) {
    return (
      <div className="p-6 bg-card border border-border rounded-lg">
        <div className="flex items-center gap-2 mb-4">
          <Bell className="w-5 h-5" />
          <h2 className="text-xl font-semibold">Paper Alerts</h2>
        </div>
        <p className="text-sm text-muted-foreground">Loading alerts...</p>
      </div>
    );
  }

  return (
    <>
      <div className="p-6 bg-card border border-border rounded-lg">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5" />
            <h2 className="text-xl font-semibold">Paper Alerts</h2>
          </div>

          <button
            onClick={() => {
              if (!canCreateMore) {
                alert('Free tier limited to 1 active alert. Upgrade to Pro for unlimited alerts!');
                return;
              }
              setIsCreateModalOpen(true);
            }}
            className={`
              flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium
              transition-colors
              ${canCreateMore
                ? 'bg-primary text-primary-foreground hover:bg-primary/90'
                : 'bg-muted text-muted-foreground cursor-not-allowed'
              }
            `}
          >
            <Plus className="w-4 h-4" />
            Create Alert
          </button>
        </div>

        <div className="mb-4">
          <p className="text-sm text-muted-foreground">
            Get notified when new papers match your interests. Papers from alerts appear first in your daily feed.
            {!isPro && (
              <span className="block mt-1 text-yellow-600 dark:text-yellow-500">
                Free tier: 1 alert. Upgrade to Pro for unlimited alerts.
              </span>
            )}
          </p>

          {alerts.length > 0 && (
            <button
              onClick={regenerateSlate}
              disabled={regeneratingSlate}
              className="mt-3 flex items-center gap-2 px-3 py-1.5 text-xs font-medium bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <RefreshCw className={`w-3 h-3 ${regeneratingSlate ? 'animate-spin' : ''}`} />
              {regeneratingSlate ? 'Regenerating...' : 'Regenerate Slate with Alert Papers'}
            </button>
          )}
        </div>

        {error && (
          <div className="mb-4 p-3 bg-destructive/10 text-destructive text-sm rounded-md">
            {error}
          </div>
        )}

        {alerts.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <Bell className="w-12 h-12 mx-auto mb-3 opacity-50" />
            <p className="text-sm">No alerts yet</p>
            <p className="text-xs mt-1">Create your first alert to get started</p>
          </div>
        ) : (
          <div className="space-y-3">
            {alerts.map((alert) => (
              <div
                key={alert.id}
                className={`
                  p-4 rounded-lg border transition-all
                  ${alert.is_active
                    ? 'bg-card border-primary/20'
                    : 'bg-muted/30 border-border opacity-60'
                  }
                `}
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className="font-semibold text-base truncate">
                        {alert.name}
                      </h3>
                      <span className="px-2 py-0.5 bg-primary/10 text-primary text-xs rounded-full whitespace-nowrap">
                        {getAlertTypeLabel(alert.alert_type)}
                      </span>
                      {alert.is_active && (
                        <span className="w-2 h-2 bg-green-500 rounded-full" title="Active" />
                      )}
                    </div>

                    <p className="text-sm text-muted-foreground mb-2 line-clamp-1">
                      {getAlertDescription(alert)}
                    </p>

                    <div className="flex items-center gap-4 text-xs text-muted-foreground">
                      <span>
                        {alert.papers_found_count || 0} papers found
                      </span>
                      {alert.last_checked_at && (
                        <span>
                          Last checked: {new Date(alert.last_checked_at).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 ml-4">
                    {alert.papers_found_count > 0 && (
                      <button
                        onClick={() => viewAlertPapers(alert.id)}
                        className="p-2 hover:bg-primary/10 text-primary rounded-md transition-colors"
                        title="View papers from this alert"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </button>
                    )}

                    <button
                      onClick={() => processAlertNow(alert.id)}
                      disabled={processingAlertId === alert.id}
                      className="p-2 hover:bg-blue-500/10 text-blue-600 rounded-md transition-colors disabled:opacity-50"
                      title="Fetch new papers now"
                    >
                      <RefreshCw className={`w-4 h-4 ${processingAlertId === alert.id ? 'animate-spin' : ''}`} />
                    </button>

                    <button
                      onClick={() => toggleAlert(alert.id, alert.is_active)}
                      className="p-2 hover:bg-muted rounded-md transition-colors"
                      title={alert.is_active ? 'Disable alert' : 'Enable alert'}
                    >
                      {alert.is_active ? (
                        <Power className="w-4 h-4 text-green-600" />
                      ) : (
                        <PowerOff className="w-4 h-4 text-muted-foreground" />
                      )}
                    </button>

                    <button
                      onClick={() => deleteAlert(alert.id, alert.name)}
                      className="p-2 hover:bg-destructive/10 text-destructive rounded-md transition-colors"
                      title="Delete alert"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-4 pt-4 border-t border-border">
          <p className="text-xs text-muted-foreground">
            Alerts are processed daily at 6:30 AM UTC. New papers will appear in your feed the next day.
          </p>
        </div>
      </div>

      <CreateAlertModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSuccess={() => {
          fetchAlerts();
          setIsCreateModalOpen(false);
        }}
        isPro={isPro}
      />
    </>
  );
}
