'use client';

import { useState, useEffect } from 'react';
import { X, Search, User, FolderTree, Network, Eye, Loader2 } from 'lucide-react';
import { ARXIV_CATEGORIES } from '@/lib/papers';
import AuthorAutocomplete from './AuthorAutocomplete';
import PaperAutocomplete from './PaperAutocomplete';

interface CreateAlertModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  isPro: boolean;
}

type AlertType = 'keyword' | 'author' | 'category' | 'related_papers';

interface AlertConfig {
  query?: string;
  author_name?: string;
  author_id?: string;
  categories?: string[];
  seed_paper_id?: string;
  seed_paper_title?: string;
}

interface PreviewPaper {
  id: string;
  title: string;
  authors?: string[];
  published_at?: string;
}

export default function CreateAlertModal({
  isOpen,
  onClose,
  onSuccess,
  isPro,
}: CreateAlertModalProps) {
  const [step, setStep] = useState<'type' | 'config' | 'preview'>('type');
  const [alertType, setAlertType] = useState<AlertType>('keyword');
  const [alertName, setAlertName] = useState('');
  const [config, setConfig] = useState<AlertConfig>({});
  const [previewPapers, setPreviewPapers] = useState<PreviewPaper[]>([]);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset state when modal closes
  useEffect(() => {
    if (!isOpen) {
      setStep('type');
      setAlertType('keyword');
      setAlertName('');
      setConfig({});
      setPreviewPapers([]);
      setError(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  async function handlePreview() {
    setIsPreviewLoading(true);
    setError(null);

    try {
      // Add timeout to prevent hanging
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000); // 15 second timeout

      const response = await fetch('/api/alerts/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ alert_type: alertType, config }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to preview');
      }

      setPreviewPapers(data.sample_papers || []);
      setStep('preview');
    } catch (err: any) {
      if (err.name === 'AbortError') {
        setError('Preview timed out. arXiv may be slow. You can still create the alert - it will work during daily processing.');
      } else {
        setError(err.message || 'Failed to load preview. You can still create the alert.');
      }
    } finally {
      setIsPreviewLoading(false);
    }
  }

  function skipToCreate() {
    // Allow creating without preview if preview fails
    setPreviewPapers([]);
    setStep('preview');
    setError(null);
  }

  async function handleCreate() {
    if (!alertName.trim()) {
      setError('Alert name is required');
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      // Step 1: Create the alert
      const response = await fetch('/api/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: alertName.trim(),
          alert_type: alertType,
          config,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        if (response.status === 403 && data.upgrade_required) {
          throw new Error('Free tier limited to 1 alert. Upgrade to Pro for unlimited alerts!');
        }
        throw new Error(data.error || 'Failed to create alert');
      }

      const createdAlert = data.alert;

      // Step 2: Immediately process the alert to populate with papers
      // This runs in the background, don't wait for it
      fetch(`/api/alerts/${createdAlert.id}/process`, {
        method: 'POST',
      }).catch(err => {
        console.error('Failed to process alert immediately:', err);
        // Don't show error to user - it will be processed by cron job
      });

      onSuccess();
    } catch (err: any) {
      setError(err.message || 'Failed to create alert');
    } finally {
      setIsSaving(false);
    }
  }

  function canProceedToPreview(): boolean {
    switch (alertType) {
      case 'keyword':
        return !!config.query?.trim();
      case 'author':
        return !!config.author_name?.trim();
      case 'category':
        return !!config.categories && config.categories.length > 0;
      case 'related_papers':
        return !!config.seed_paper_id?.trim();
      default:
        return false;
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-card border border-border rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-border sticky top-0 bg-card z-10">
          <h2 className="text-xl font-semibold">Create Paper Alert</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-muted rounded-md transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6">
          {error && (
            <div className="mb-4 p-3 bg-destructive/10 text-destructive text-sm rounded-md">
              {error}
            </div>
          )}

          {/* Step 1: Select Alert Type */}
          {step === 'type' && (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2">Alert Type</label>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {[
                    {
                      type: 'keyword' as AlertType,
                      icon: Search,
                      label: 'Keyword Search',
                      desc: 'Track papers matching specific keywords',
                    },
                    {
                      type: 'author' as AlertType,
                      icon: User,
                      label: 'Author Tracking',
                      desc: 'Follow a specific researcher',
                    },
                    {
                      type: 'category' as AlertType,
                      icon: FolderTree,
                      label: 'Category Monitoring',
                      desc: 'Watch arXiv categories',
                    },
                    {
                      type: 'related_papers' as AlertType,
                      icon: Network,
                      label: 'Related Papers',
                      desc: 'Papers similar to a seed paper',
                    },
                  ].map(({ type, icon: Icon, label, desc }) => (
                    <button
                      key={type}
                      onClick={() => {
                        setAlertType(type);
                        setConfig({});
                      }}
                      className={`
                        p-4 rounded-lg border-2 text-left transition-all
                        ${alertType === type
                          ? 'border-primary bg-primary/5'
                          : 'border-border hover:border-primary/50'
                        }
                      `}
                    >
                      <Icon className="w-5 h-5 mb-2" />
                      <div className="font-medium">{label}</div>
                      <div className="text-xs text-muted-foreground mt-1">{desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <button
                onClick={() => setStep('config')}
                className="w-full py-2 px-4 bg-primary text-primary-foreground rounded-md hover:bg-primary/90 transition-colors"
              >
                Next
              </button>
            </div>
          )}

          {/* Step 2: Configure Alert */}
          {step === 'config' && (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2">Alert Name</label>
                <input
                  type="text"
                  value={alertName}
                  onChange={(e) => setAlertName(e.target.value)}
                  placeholder="e.g., Machine Learning Papers"
                  className="w-full px-3 py-2 border border-border rounded-md bg-background"
                />
              </div>

              {/* Keyword Config */}
              {alertType === 'keyword' && (
                <>
                  <div>
                    <label className="block text-sm font-medium mb-2">Search Query</label>
                    <input
                      type="text"
                      value={config.query || ''}
                      onChange={(e) => setConfig({ ...config, query: e.target.value })}
                      placeholder="e.g., transformers attention mechanism"
                      className="w-full px-3 py-2 border border-border rounded-md bg-background"
                    />
                    <p className="text-xs text-muted-foreground mt-1">
                      Searches in title, abstract, and full text
                    </p>
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-2">
                      Categories (Optional)
                    </label>
                    <select
                      multiple
                      size={5}
                      value={config.categories || []}
                      onChange={(e) => {
                        const selected = Array.from(e.target.selectedOptions, opt => opt.value);
                        setConfig({ ...config, categories: selected });
                      }}
                      className="w-full px-3 py-2 border border-border rounded-md bg-background"
                    >
                      {ARXIV_CATEGORIES.slice(0, 40).map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.id} - {cat.name}
                        </option>
                      ))}
                    </select>
                    <p className="text-xs text-muted-foreground mt-1">
                      Hold Cmd/Ctrl to select multiple
                    </p>
                  </div>
                </>
              )}

              {/* Author Config */}
              {alertType === 'author' && (
                <div>
                  <label className="block text-sm font-medium mb-2">Author Name</label>
                  <AuthorAutocomplete
                    value={config.author_name || ''}
                    onChange={(name, authorId) => {
                      setConfig({ ...config, author_name: name, author_id: authorId });
                    }}
                    placeholder="Search for an author (e.g., Geoffrey Hinton)"
                  />
                </div>
              )}

              {/* Category Config */}
              {alertType === 'category' && (
                <div>
                  <label className="block text-sm font-medium mb-2">Categories</label>
                  <select
                    multiple
                    size={8}
                    value={config.categories || []}
                    onChange={(e) => {
                      const selected = Array.from(e.target.selectedOptions, opt => opt.value);
                      setConfig({ ...config, categories: selected });
                    }}
                    className="w-full px-3 py-2 border border-border rounded-md bg-background"
                  >
                    {ARXIV_CATEGORIES.slice(0, 40).map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.id} - {cat.name}
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-muted-foreground mt-1">
                    Hold Cmd/Ctrl to select multiple categories
                  </p>
                </div>
              )}

              {/* Related Papers Config */}
              {alertType === 'related_papers' && (
                <div>
                  <label className="block text-sm font-medium mb-2">Seed Paper</label>
                  <PaperAutocomplete
                    value={config.seed_paper_id || ''}
                    onSelect={(paperId, paperTitle) => {
                      setConfig({
                        ...config,
                        seed_paper_id: paperId,
                        seed_paper_title: paperTitle
                      });
                    }}
                    placeholder="Search by title or arXiv ID (e.g., 2103.00020)"
                  />
                </div>
              )}

              <div className="flex gap-3">
                <button
                  onClick={() => setStep('type')}
                  className="flex-1 py-2 px-4 border border-border rounded-md hover:bg-muted transition-colors"
                >
                  Back
                </button>
                {error ? (
                  <button
                    onClick={skipToCreate}
                    className="flex-1 py-2 px-4 bg-yellow-600 text-white rounded-md hover:bg-yellow-700 transition-colors"
                  >
                    Skip Preview & Create
                  </button>
                ) : (
                  <button
                    onClick={handlePreview}
                    disabled={!canProceedToPreview() || isPreviewLoading}
                    className="flex-1 py-2 px-4 bg-primary text-primary-foreground rounded-md hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {isPreviewLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Loading...
                      </>
                    ) : (
                      <>
                        <Eye className="w-4 h-4" />
                        Preview
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Step 3: Preview Results */}
          {step === 'preview' && (
            <div className="space-y-4">
              <div>
                <h3 className="font-medium mb-2">Preview Results</h3>
                <p className="text-sm text-muted-foreground mb-4">
                  Found {previewPapers.length} matching papers. Here's a sample of what this alert will find:
                </p>

                {previewPapers.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <p className="text-sm">No papers found matching these criteria</p>
                    <p className="text-xs mt-1">Try adjusting your search parameters</p>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {previewPapers.slice(0, 5).map((paper) => (
                      <div key={paper.id} className="p-3 bg-muted/50 rounded-md">
                        <p className="text-sm font-medium line-clamp-2">{paper.title}</p>
                        {paper.authors && paper.authors.length > 0 && (
                          <p className="text-xs text-muted-foreground mt-1">
                            {paper.authors.slice(0, 3).join(', ')}
                            {paper.authors.length > 3 && ' et al.'}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => setStep('config')}
                  className="flex-1 py-2 px-4 border border-border rounded-md hover:bg-muted transition-colors"
                >
                  Back
                </button>
                <button
                  onClick={handleCreate}
                  disabled={isSaving || !alertName.trim()}
                  className="flex-1 py-2 px-4 bg-primary text-primary-foreground rounded-md hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    'Create Alert'
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
