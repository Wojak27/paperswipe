'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  FileText, Search, MessageSquare, ArrowLeft, Send, Check, X,
  RefreshCw, Eye, Edit3, Trash2, Plus, Loader2, ExternalLink, ChevronDown,
  Upload, ImageIcon, BookOpen, Type, Settings2, FileEdit, Clock, Calendar,
  Play,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast, type ToastProps } from '@/components/ui/toast';
import StyledMarkdownEditor from '@/components/markdown-editor/StyledMarkdownEditor';
import DiffView from '@/components/markdown-editor/DiffView';
import MarkdownRenderer from '@/components/markdown-editor/MarkdownRenderer';

// Types
interface BlogPost {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  author: string;
  status: string;
  tags: string[];
  excerpt: string;
  content: string;
  image_url: string | null;
  target_keyword: string | null;
  meta_title: string | null;
  meta_description: string | null;
  citations: any[] | null;
  published_at: string | null;
  created_at: string;
  llm_model: string | null;
  generation_tokens: number | null;
  llm_cost: number | null;
}

interface KeywordJob {
  id: string;
  status: string;
  model: string | null;
  steps_completed: { step: string; completedAt: string; tokens?: number; cost?: number; output?: string; failed?: boolean; error?: string }[];
  error_message: string | null;
  total_tokens: number;
  total_cost: number;
  created_at: string;
}

interface Keyword {
  id: string;
  keyword: string;
  source: string;
  priority_score: number;
  status: string;
  created_at: string;
  job: KeywordJob | null;
}

interface EditSuggestion {
  original: string;
  replacement: string;
  reason: string;
}

interface Reference {
  marker: string;
  title: string;
  url: string;
}

interface MetadataUpdate {
  field: 'title' | 'excerpt' | 'tags' | 'slug';
  value: string | string[];
  reason: string;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

const AGENT_STEPS = [
  { key: 'analyzing', label: 'Analyze' },
  { key: 'searching_articles', label: 'Search' },
  { key: 'suggesting', label: 'Suggest' },
  { key: 'responding', label: 'Respond' },
] as const;

type Tab = 'review' | 'all' | 'keywords' | 'jobs';

interface GenerationJobRow {
  id: string;
  keyword_id: string;
  blog_post_id: string | null;
  status: string;
  model: string | null;
  steps_completed: { step: string; completedAt: string; tokens?: number; cost?: number; output?: string; failed?: boolean; error?: string }[];
  error_message: string | null;
  total_tokens: number;
  total_cost: number;
  retry_count: number;
  created_at: string;
  blog_keywords: { keyword: string } | null;
}

const STATUS_COLORS: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-700',
  review: 'bg-amber-100 text-amber-700',
  approved: 'bg-blue-100 text-blue-700',
  published: 'bg-green-100 text-green-700',
  rejected: 'bg-red-100 text-red-700',
  queued: 'bg-purple-100 text-purple-700',
  generating: 'bg-blue-100 text-blue-700',
  generated: 'bg-green-100 text-green-700',
};

export default function AdminBlogPage() {
  const [tab, setTab] = useState<Tab>('review');
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [keywords, setKeywords] = useState<Keyword[]>([]);
  const [jobs, setJobs] = useState<GenerationJobRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedPost, setSelectedPost] = useState<BlogPost | null>(null);
  const [showGenerateDialog, setShowGenerateDialog] = useState(false);
  const { showToast } = useToast();

  // Fetch data based on active tab
  useEffect(() => {
    if (tab === 'keywords') {
      fetchKeywords();
    } else if (tab === 'jobs') {
      fetchJobs();
    } else {
      fetchPosts(tab === 'review' ? 'review' : undefined);
    }
  }, [tab]);

  async function fetchPosts(status?: string) {
    setLoading(true);
    try {
      const url = status
        ? `/api/admin/blog/posts?status=${status}`
        : '/api/admin/blog/posts';
      const res = await fetch(url);
      const data = await res.json();
      setPosts(data.posts || []);
    } catch {
      showToast({ message: 'Failed to load posts', type: 'error' });
    }
    setLoading(false);
  }

  async function fetchKeywords() {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/blog/keywords');
      const data = await res.json();
      setKeywords(data.keywords || []);
    } catch {
      showToast({ message: 'Failed to load keywords', type: 'error' });
    }
    setLoading(false);
  }

  async function fetchJobs() {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/blog/jobs');
      const data = await res.json();
      setJobs(data.jobs || []);
    } catch {
      showToast({ message: 'Failed to load jobs', type: 'error' });
    }
    setLoading(false);
  }

  // If a post is selected, show the editor view
  if (selectedPost) {
    return (
      <ArticleEditor
        post={selectedPost}
        onBack={() => {
          setSelectedPost(null);
          fetchPosts(tab === 'review' ? 'review' : undefined);
        }}
        showToast={showToast}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold">Blog Management</h2>
          <p className="text-muted-foreground mt-1">
            Manage automated articles, review drafts, and track keywords
          </p>
        </div>
        <Button onClick={() => setShowGenerateDialog(true)}>
          <Plus className="h-4 w-4 mr-1" />
          Generate Article
        </Button>
      </div>

      {showGenerateDialog && (
        <GenerateArticleDialog
          onClose={() => setShowGenerateDialog(false)}
          showToast={showToast}
          onCreated={() => { setTab('jobs'); fetchJobs(); }}
        />
      )}

      {/* Tabs */}
      <div className="flex gap-1 border-b border-border">
        {[
          { key: 'review' as Tab, label: 'Review Queue', icon: FileText },
          { key: 'all' as Tab, label: 'All Posts', icon: Eye },
          { key: 'keywords' as Tab, label: 'Keywords', icon: Search },
          { key: 'jobs' as Tab, label: 'Jobs', icon: Play },
        ].map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
              tab === key
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {/* Content */}
      {loading ? (
        <div className="text-center py-12">
          <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2" />
          <p className="text-muted-foreground">Loading...</p>
        </div>
      ) : tab === 'jobs' ? (
        <JobsPanel jobs={jobs} onRefresh={fetchJobs} showToast={showToast} />
      ) : tab === 'keywords' ? (
        <KeywordsPanel keywords={keywords} onRefresh={fetchKeywords} showToast={showToast} />
      ) : (
        <PostsList
          posts={posts}
          onSelect={setSelectedPost}
          showToast={showToast}
          onRefresh={() => fetchPosts(tab === 'review' ? 'review' : undefined)}
        />
      )}
    </div>
  );
}

// ─── Posts List ───────────────────────────────────────────────────────────────

function PostsList({
  posts,
  onSelect,
  showToast,
  onRefresh,
}: {
  posts: BlogPost[];
  onSelect: (post: BlogPost) => void;
  showToast: (props: ToastProps) => void;
  onRefresh: () => void;
}) {
  if (posts.length === 0) {
    return (
      <div className="text-center py-12 border border-dashed border-border rounded-lg">
        <FileText className="h-8 w-8 mx-auto mb-3 text-muted-foreground" />
        <p className="text-muted-foreground">No posts found</p>
      </div>
    );
  }

  return (
    <div className="border border-border rounded-lg overflow-hidden">
      <table className="w-full">
        <thead className="bg-muted">
          <tr>
            <th className="px-4 py-3 text-left text-sm font-medium">Title</th>
            <th className="px-4 py-3 text-left text-sm font-medium">Status</th>
            <th className="px-4 py-3 text-left text-sm font-medium">Keyword</th>
            <th className="px-4 py-3 text-left text-sm font-medium">Date</th>
            <th className="px-4 py-3 text-left text-sm font-medium">Cost</th>
            <th className="px-4 py-3 text-right text-sm font-medium">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {posts.map((post) => (
            <tr key={post.id} className="hover:bg-muted/50">
              <td className="px-4 py-3">
                <button
                  onClick={() => onSelect(post)}
                  className="text-sm font-medium hover:text-primary transition-colors text-left"
                >
                  {post.title}
                </button>
              </td>
              <td className="px-4 py-3">
                <span className={`text-xs px-2 py-1 rounded-full ${STATUS_COLORS[post.status] || 'bg-gray-100 text-gray-700'}`}>
                  {post.status}
                </span>
              </td>
              <td className="px-4 py-3 text-sm text-muted-foreground">
                {post.target_keyword || '—'}
              </td>
              <td className="px-4 py-3 text-sm text-muted-foreground">
                {new Date(post.published_at || post.created_at).toLocaleDateString()}
              </td>
              <td className="px-4 py-3 text-sm text-muted-foreground">
                {post.llm_cost ? `$${post.llm_cost.toFixed(4)}` : '—'}
              </td>
              <td className="px-4 py-3 text-right">
                <div className="flex gap-1 justify-end">
                  <Button variant="ghost" size="sm" onClick={() => onSelect(post)}>
                    <Edit3 className="h-4 w-4" />
                  </Button>
                  {post.status === 'published' && (
                    <Button variant="ghost" size="sm" asChild>
                      <a href={`/blog/${post.slug}`} target="_blank" rel="noopener noreferrer">
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    </Button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ─── Jobs Panel ─────────────────────────────────────────────────────────────

const JOB_STEPS = [
  { key: 'planning', label: 'Plan' },
  { key: 'researching', label: 'Research' },
  { key: 'writing', label: 'Write' },
  { key: 'citing', label: 'Cite' },
  { key: 'illustrating', label: 'Illustrate' },
  { key: 'completed', label: 'Done' },
];

/** Map job status to a progress index. Each status means that step is DONE, so the index
 *  points to the NEXT step (which shows as "current" in the bar). */
const STATUS_ORDER: Record<string, number> = {
  pending: -1, planning: 1, researching: 1, researched: 2, writing: 3,
  citing: 4, illustrating: 5, completed: 6, failed: -2,
};

function getStepStyle(stepIndex: number, jobStatus: string, stepsCompleted: { step: string; failed?: boolean }[]) {
  const statusIdx = STATUS_ORDER[jobStatus] ?? -1;
  const hasFailed = stepsCompleted.some((s) => s.failed);

  if (stepIndex < statusIdx) return 'bg-green-100 text-green-700'; // completed
  if (stepIndex === statusIdx) {
    if (jobStatus === 'failed' && hasFailed) return 'bg-red-100 text-red-700';
    return 'bg-blue-100 text-blue-700 font-medium'; // current
  }
  return 'bg-muted text-muted-foreground'; // pending
}

function getConnectorStyle(stepIndex: number, jobStatus: string) {
  const statusIdx = STATUS_ORDER[jobStatus] ?? -1;
  return stepIndex < statusIdx ? 'bg-green-400' : 'bg-border';
}

/** Shared step details rendering used by both JobsPanel and KeywordsPanel. */
function StepDetails({ steps, jobId, expandedOutputs, toggleOutput }: {
  steps: { step: string; completedAt: string; tokens?: number; cost?: number; output?: string; failed?: boolean; error?: string }[];
  jobId: string;
  expandedOutputs: Set<string>;
  toggleOutput: (key: string) => void;
}) {
  if (steps.length === 0) return null;
  return (
    <div className="text-xs text-muted-foreground space-y-1">
      {steps.map((s, i) => {
        const outputKey = `${jobId}-${i}`;
        return (
          <div key={i}>
            <div className="flex items-center gap-2">
              {s.failed
                ? <X className="h-3 w-3 text-red-500 shrink-0" />
                : <Check className="h-3 w-3 text-green-500 shrink-0" />
              }
              <span className={`font-medium ${s.failed ? 'text-red-600' : ''}`}>{s.step}</span>
              {!!s.tokens && <span>{s.tokens.toLocaleString()} tokens</span>}
              {!!s.cost && <span>${s.cost.toFixed(4)}</span>}
              <span className="ml-auto">{new Date(s.completedAt).toLocaleTimeString()}</span>
              {s.output && (
                <button
                  onClick={(e) => { e.stopPropagation(); toggleOutput(outputKey); }}
                  className="text-blue-500 hover:text-blue-700 underline ml-1"
                >
                  {expandedOutputs.has(outputKey) ? 'Hide' : 'Show'}
                </button>
              )}
            </div>
            {s.output && expandedOutputs.has(outputKey) && (
              <p className="mt-1 ml-6 text-muted-foreground bg-muted p-2 rounded text-xs whitespace-pre-wrap">
                {s.output}
              </p>
            )}
            {s.failed && s.error && (
              <p className="mt-1 ml-6 text-red-600 text-xs">{s.error}</p>
            )}
          </div>
        );
      })}
    </div>
  );
}

function JobsPanel({
  jobs,
  onRefresh,
  showToast,
}: {
  jobs: GenerationJobRow[];
  onRefresh: () => void;
  showToast: (props: ToastProps) => void;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [expandedOutputs, setExpandedOutputs] = useState<Set<string>>(new Set());

  function toggleOutput(key: string) {
    setExpandedOutputs((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  }

  // Auto-poll: refresh jobs every 30 seconds while any job is active
  const activeJobs = jobs.filter((j) => !['completed', 'failed', 'pending'].includes(j.status));
  useEffect(() => {
    if (activeJobs.length === 0) return;
    const interval = setInterval(onRefresh, 30000);
    return () => clearInterval(interval);
  }, [activeJobs.length, onRefresh]);

  async function cancelJob(_jobId: string, keywordId: string) {
    try {
      const res = await fetch('/api/admin/blog/generate', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keywordId }),
      });
      if (res.ok) {
        showToast({ message: 'Job cancelled', type: 'success' });
        onRefresh();
      } else {
        showToast({ message: 'Failed to cancel job', type: 'error' });
      }
    } catch {
      showToast({ message: 'Failed to cancel job', type: 'error' });
    }
  }

  const finishedJobs = jobs.filter((j) => ['completed', 'failed'].includes(j.status));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {activeJobs.length} active{activeJobs.length > 0 ? ' (auto-refreshing)' : ''} &middot; {finishedJobs.length} finished
        </p>
        <Button variant="outline" size="sm" onClick={onRefresh}>
          <RefreshCw className="h-4 w-4 mr-1" />
          Refresh
        </Button>
      </div>

      {jobs.length === 0 ? (
        <div className="text-center py-12 border border-dashed border-border rounded-lg">
          <Play className="h-8 w-8 mx-auto mb-3 text-muted-foreground" />
          <p className="text-muted-foreground">No generation jobs yet</p>
        </div>
      ) : (
        <div className="space-y-2">
          {jobs.map((job) => {
            const isActive = !['completed', 'failed'].includes(job.status);
            return (
              <div key={job.id} className="border border-border rounded-lg overflow-hidden">
                <button
                  onClick={() => setExpandedId(expandedId === job.id ? null : job.id)}
                  className="w-full px-4 py-3 flex items-center gap-3 hover:bg-muted/50 text-left"
                >
                  <span className={`inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full shrink-0 ${
                    job.status === 'failed' ? 'bg-red-100 text-red-700'
                      : job.status === 'completed' ? 'bg-green-100 text-green-700'
                      : 'bg-blue-100 text-blue-700'
                  }`}>
                    {isActive && <Loader2 className="h-3 w-3 animate-spin" />}
                    {job.status}
                  </span>
                  <span className="text-sm font-medium truncate flex-1">
                    {job.blog_keywords?.keyword || job.keyword_id}
                  </span>
                  {job.model && (
                    <span className="text-xs text-muted-foreground shrink-0">{job.model}</span>
                  )}
                  <span className="text-xs text-muted-foreground shrink-0">
                    {new Date(job.created_at).toLocaleDateString()}
                  </span>
                  <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform shrink-0 ${expandedId === job.id ? 'rotate-180' : ''}`} />
                </button>

                {expandedId === job.id && (
                  <div className="px-4 py-3 border-t border-border bg-muted/30 space-y-3">
                    {/* Step progress bar */}
                    <div className="flex items-center gap-1">
                      {JOB_STEPS.map(({ key, label }, i) => (
                        <React.Fragment key={key}>
                          {i > 0 && <div className={`h-px flex-1 ${getConnectorStyle(i, job.status)}`} />}
                          <div className={`text-xs px-2 py-0.5 rounded-full whitespace-nowrap ${getStepStyle(i, job.status, job.steps_completed)}`}>
                            {label}
                          </div>
                        </React.Fragment>
                      ))}
                    </div>

                    {/* Step details with output reveal */}
                    <StepDetails
                      steps={job.steps_completed}
                      jobId={job.id}
                      expandedOutputs={expandedOutputs}
                      toggleOutput={toggleOutput}
                    />

                    {job.error_message && (
                      <p className="text-xs text-red-600">{job.error_message}</p>
                    )}

                    {/* Summary + actions */}
                    <div className="flex items-center justify-between">
                      <div className="text-xs text-muted-foreground">
                        {job.total_tokens > 0 && (
                          <span>{job.total_tokens.toLocaleString()} tokens &middot; ${job.total_cost.toFixed(4)}</span>
                        )}
                        {job.retry_count > 0 && (
                          <span className="ml-2">({job.retry_count} retries)</span>
                        )}
                      </div>
                      {isActive && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-red-600 hover:text-red-700"
                          onClick={(e) => { e.stopPropagation(); cancelJob(job.id, job.keyword_id); }}
                        >
                          Cancel
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Keywords Panel ──────────────────────────────────────────────────────────

function KeywordsPanel({
  keywords,
  onRefresh,
  showToast,
}: {
  keywords: Keyword[];
  onRefresh: () => void;
  showToast: (props: ToastProps) => void;
}) {
  const [newKeyword, setNewKeyword] = useState('');
  const [adding, setAdding] = useState(false);

  async function addKeyword() {
    if (!newKeyword.trim()) return;
    setAdding(true);
    try {
      const res = await fetch('/api/admin/blog/keywords', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keyword: newKeyword.trim() }),
      });
      if (res.ok) {
        showToast({ message: 'Keyword added', type: 'success' });
        setNewKeyword('');
        onRefresh();
      } else {
        const data = await res.json();
        showToast({ message: data.error || 'Failed to add keyword', type: 'error' });
      }
    } catch {
      showToast({ message: 'Failed to add keyword', type: 'error' });
    }
    setAdding(false);
  }

  async function triggerGeneration(keywordId: string) {
    try {
      const res = await fetch('/api/admin/blog/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keywordId }),
      });
      const data = await res.json();
      if (res.ok) {
        showToast({ message: 'Generation job created', type: 'success' });
        onRefresh();
      } else {
        showToast({ message: data.error || 'Failed to start generation', type: 'error' });
      }
    } catch (err) {
      showToast({ message: `Failed to start generation: ${err}`, type: 'error' });
    }
  }

  async function cancelGeneration(keywordId: string) {
    try {
      const res = await fetch('/api/admin/blog/generate', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keywordId }),
      });
      if (res.ok) {
        showToast({ message: 'Job cancelled', type: 'success' });
        onRefresh();
      } else {
        showToast({ message: 'Failed to cancel job', type: 'error' });
      }
    } catch {
      showToast({ message: 'Failed to cancel job', type: 'error' });
    }
  }

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [expandedOutputs, setExpandedOutputs] = useState<Set<string>>(new Set());

  function toggleOutput(key: string) {
    setExpandedOutputs((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  }

  return (
    <div className="space-y-4">
      {/* Add keyword */}
      <div className="flex gap-2">
        <input
          type="text"
          value={newKeyword}
          onChange={(e) => setNewKeyword(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && addKeyword()}
          placeholder="Add a keyword..."
          className="flex-1 px-3 py-2 border border-border rounded-md text-sm"
        />
        <Button onClick={addKeyword} disabled={adding || !newKeyword.trim()}>
          {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4 mr-1" />}
          Add
        </Button>
        <Button variant="outline" onClick={onRefresh}>
          <RefreshCw className="h-4 w-4 mr-1" />
          Refresh
        </Button>
      </div>

      {keywords.length === 0 ? (
        <div className="text-center py-12 border border-dashed border-border rounded-lg">
          <Search className="h-8 w-8 mx-auto mb-3 text-muted-foreground" />
          <p className="text-muted-foreground">No keywords yet</p>
        </div>
      ) : (
        <div className="border border-border rounded-lg overflow-hidden">
          <table className="w-full">
            <thead className="bg-muted">
              <tr>
                <th className="px-4 py-3 text-left text-sm font-medium">Keyword</th>
                <th className="px-4 py-3 text-left text-sm font-medium">Source</th>
                <th className="px-4 py-3 text-left text-sm font-medium">Score</th>
                <th className="px-4 py-3 text-left text-sm font-medium">Status</th>
                <th className="px-4 py-3 text-left text-sm font-medium">Job</th>
                <th className="px-4 py-3 text-right text-sm font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {keywords.map((kw) => (
                <React.Fragment key={kw.id}>
                  <tr className="hover:bg-muted/50">
                    <td className="px-4 py-3 text-sm font-medium">{kw.keyword}</td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">{kw.source}</td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">
                      {kw.priority_score.toFixed(2)}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full ${STATUS_COLORS[kw.status] || 'bg-gray-100 text-gray-700'}`}>
                        {kw.status === 'generating' && <Loader2 className="h-3 w-3 animate-spin" />}
                        {kw.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {kw.job ? (
                        <button
                          onClick={() => setExpandedId(expandedId === kw.id ? null : kw.id)}
                          className="inline-flex items-center gap-1 text-xs hover:underline"
                        >
                          <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full ${
                            kw.job.status === 'failed' ? 'bg-red-100 text-red-700'
                              : kw.job.status === 'completed' ? 'bg-green-100 text-green-700'
                              : 'bg-blue-100 text-blue-700'
                          }`}>
                            {!['completed', 'failed', 'pending'].includes(kw.job.status) && (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            )}
                            {kw.job.status}
                          </span>
                          {kw.job.model && (
                            <span className="text-muted-foreground ml-1">{kw.job.model}</span>
                          )}
                          <ChevronDown className={`h-3 w-3 text-muted-foreground transition-transform ${expandedId === kw.id ? 'rotate-180' : ''}`} />
                        </button>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      {kw.status === 'queued' && (
                        <Button variant="outline" size="sm" onClick={() => triggerGeneration(kw.id)}>
                          Generate
                        </Button>
                      )}
                      {(kw.status === 'queued' || kw.status === 'generating') && (
                        <Button variant="outline" size="sm" className="text-red-600 hover:text-red-700" onClick={() => cancelGeneration(kw.id)}>
                          Cancel
                        </Button>
                      )}
                    </td>
                  </tr>
                  {expandedId === kw.id && kw.job && (
                    <tr>
                      <td colSpan={6} className="px-4 py-3 bg-muted/30">
                        <div className="space-y-2">
                          {/* Step progress bar */}
                          <div className="flex items-center gap-1">
                            {JOB_STEPS.map(({ key, label }, i) => (
                              <React.Fragment key={key}>
                                {i > 0 && <div className={`h-px flex-1 ${getConnectorStyle(i, kw.job!.status)}`} />}
                                <div className={`text-xs px-2 py-0.5 rounded-full whitespace-nowrap ${getStepStyle(i, kw.job!.status, kw.job!.steps_completed)}`}>
                                  {label}
                                </div>
                              </React.Fragment>
                            ))}
                          </div>
                          {/* Step details with output reveal */}
                          <StepDetails
                            steps={kw.job.steps_completed}
                            jobId={kw.job.id}
                            expandedOutputs={expandedOutputs}
                            toggleOutput={toggleOutput}
                          />
                          {kw.job.error_message && (
                            <p className="text-xs text-red-600 mt-1">{kw.job.error_message}</p>
                          )}
                          {kw.job.total_tokens > 0 && (
                            <p className="text-xs text-muted-foreground mt-1">
                              Total: {kw.job.total_tokens.toLocaleString()} tokens &middot; ${kw.job.total_cost.toFixed(4)}
                            </p>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ─── Article Editor ──────────────────────────────────────────────────────────

/** Turn [1], [2] etc. in markdown into clickable links to the reference URL. */
function linkifyCitations(text: string, refs: Reference[]): string {
  let result = text;
  for (const ref of refs) {
    if (!ref.url) continue;
    const safeTitle = (ref.title || ref.url).replace(/"/g, '&quot;');
    result = result.split(ref.marker).join(
      `<a href="${ref.url}" target="_blank" rel="noopener noreferrer" title="${safeTitle}" style="text-decoration:underline;text-decoration-style:dotted;text-underline-offset:3px;cursor:pointer">${ref.marker}</a>`,
    );
  }
  return result;
}

function ArticleEditor({
  post: initialPost,
  onBack,
  showToast,
}: {
  post: BlogPost;
  onBack: () => void;
  showToast: (props: ToastProps) => void;
}) {
  const [post, setPost] = useState<BlogPost>(initialPost);
  const [mode, setMode] = useState<'preview' | 'edit'>('preview');
  const [editorTab, setEditorTab] = useState<'title' | 'body' | 'preview' | 'metadata'>('body');
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);

  // Chat state
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [agentStatus, setAgentStatus] = useState<string | null>(null);
  const [stageDetails, setStageDetails] = useState<Record<string, string>>({});
  const [expandedStage, setExpandedStage] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Model selection for chat
  const [chatModel, setChatModel] = useState(() => {
    try { return localStorage.getItem('blog-chat-model') || ''; } catch { return ''; }
  });
  const [chatModels, setChatModels] = useState<{ id: string; name: string }[]>([]);

  // Inline edit suggestions (shown as diff cards in editor)
  const [pendingEdits, setPendingEdits] = useState<EditSuggestion[]>([]);

  useEffect(() => {
    fetch('/api/admin/blog/models')
      .then((r) => r.json())
      .then((d) => { if (d.models?.length) setChatModels(d.models); })
      .catch(() => {});
  }, []);

  // Editable fields
  const [title, setTitle] = useState(post.title);
  const [slug, setSlug] = useState(post.slug);
  const [excerpt, setExcerpt] = useState(post.excerpt);
  const [tags, setTags] = useState(post.tags.join(', '));
  const [content, setContent] = useState(post.content);
  const [imageUrl, setImageUrl] = useState(post.image_url || '');
  const [uploadingImage, setUploadingImage] = useState(false);
  const imageInputRef = useRef<HTMLInputElement>(null);

  // References state — parsed from citations JSONB
  const [references, setReferences] = useState<Reference[]>(() => {
    return (post.citations || []).map((c: any, i: number) => ({
      marker: c.marker || `[${i + 1}]`,
      title: c.title || c.url || '',
      url: c.url || '',
    })).filter((r: Reference) => r.url);
  });
  const [showRefPanel, setShowRefPanel] = useState(false);
  const [newRefUrl, setNewRefUrl] = useState('');
  const [newRefTitle, setNewRefTitle] = useState('');

  async function handleImageUpload(file: File) {
    setUploadingImage(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('slug', slug);
      formData.append('postId', post.id);
      const res = await fetch('/api/admin/blog/upload-image', {
        method: 'POST',
        body: formData,
      });
      if (res.ok) {
        const data = await res.json();
        setImageUrl(data.imageUrl);
        showToast({ message: 'Image uploaded', type: 'success' });
      } else {
        const data = await res.json();
        showToast({ message: data.error || 'Upload failed', type: 'error' });
      }
    } catch {
      showToast({ message: 'Upload failed', type: 'error' });
    }
    setUploadingImage(false);
  }

  // Load saved conversation on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem(`blog-chat-${post.id}`);
      if (saved) setChatMessages(JSON.parse(saved));
    } catch { /* ignore */ }
  }, [post.id]);

  // Save conversation on change
  useEffect(() => {
    if (chatMessages.length > 0) {
      localStorage.setItem(`blog-chat-${post.id}`, JSON.stringify(chatMessages));
    }
  }, [chatMessages, post.id]);

  // Auto-scroll chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  // Auto-save with debounce (2s after last change)
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const isInitialMount = useRef(true);

  useEffect(() => {
    // Skip auto-save on initial mount
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }

    setSaveStatus('idle');
    const timer = setTimeout(async () => {
      setSaveStatus('saving');
      try {
        const res = await fetch(`/api/admin/blog/posts/${post.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title,
            slug,
            excerpt,
            tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
            content,
            image_url: imageUrl || null,
            citations: references.map((r) => ({ marker: r.marker, title: r.title, url: r.url })),
          }),
        });
        if (res.ok) {
          const data = await res.json();
          setPost(data.post);
          setSaveStatus('saved');
        } else {
          setSaveStatus('idle');
        }
      } catch {
        setSaveStatus('idle');
      }
    }, 2000);

    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, slug, excerpt, tags, content, imageUrl, references]);

  async function savePost() {
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/blog/posts/${post.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          slug,
          excerpt,
          tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
          content,
          image_url: imageUrl || null,
          citations: references.map((r) => ({ marker: r.marker, title: r.title, url: r.url })),
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setPost(data.post);
        showToast({ message: 'Post saved', type: 'success' });
      } else {
        showToast({ message: 'Failed to save', type: 'error' });
      }
    } catch {
      showToast({ message: 'Failed to save', type: 'error' });
    }
    setSaving(false);
  }

  async function publishPost() {
    setPublishing(true);
    try {
      // Save first
      await fetch(`/api/admin/blog/posts/${post.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, slug, excerpt, tags: tags.split(',').map((t) => t.trim()).filter(Boolean), content, image_url: imageUrl || null, citations: references.map((r) => ({ marker: r.marker, title: r.title, url: r.url })) }),
      });

      const res = await fetch(`/api/admin/blog/posts/${post.id}/publish`, {
        method: 'POST',
      });
      if (res.ok) {
        const data = await res.json();
        setPost(data.post);
        showToast({ message: 'Post published!', type: 'success' });
      } else {
        showToast({ message: 'Failed to publish', type: 'error' });
      }
    } catch {
      showToast({ message: 'Failed to publish', type: 'error' });
    }
    setPublishing(false);
  }

  async function rejectPost() {
    try {
      const res = await fetch(`/api/admin/blog/posts/${post.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'rejected' }),
      });
      if (res.ok) {
        showToast({ message: 'Post rejected', type: 'success' });
        onBack();
      }
    } catch {
      showToast({ message: 'Failed to reject', type: 'error' });
    }
  }

  const STATUS_LABELS: Record<string, string> = {
    thinking: 'Understanding your request...',
    searching_articles: 'Searching the web...',
    analyzing: 'Analyzing content...',
    suggesting: 'Generating edit suggestions...',
    responding: 'Writing response...',
    done: '',
  };

  // Reference management functions
  function addReference(ref: { title: string; url: string }) {
    if (!ref.url) return;
    const exists = references.some((r) => r.url === ref.url);
    if (exists) return;
    const marker = `[${references.length + 1}]`;
    setReferences((prev) => [...prev, { marker, title: ref.title, url: ref.url }]);
  }

  function removeReference(index: number) {
    setReferences((prev) => {
      const updated = prev.filter((_, i) => i !== index);
      // Re-number markers
      return updated.map((r, i) => ({ ...r, marker: `[${i + 1}]` }));
    });
  }

  function addManualReference() {
    if (!newRefUrl.trim()) return;
    addReference({ title: newRefTitle.trim() || newRefUrl.trim(), url: newRefUrl.trim() });
    setNewRefUrl('');
    setNewRefTitle('');
  }

  // Inline edit functions
  function acceptEdit(editIndex: number) {
    const edit = pendingEdits[editIndex];
    if (!edit) return;
    if (content.includes(edit.original)) {
      setContent(content.replace(edit.original, edit.replacement));
      setPendingEdits((prev) => prev.filter((_, i) => i !== editIndex));
      showToast({ message: 'Edit applied', type: 'success' });
    } else {
      showToast({ message: 'Could not find original text in article', type: 'error' });
    }
  }

  function rejectEdit(editIndex: number) {
    setPendingEdits((prev) => prev.filter((_, i) => i !== editIndex));
  }

  function acceptAllEdits() {
    let updated = content;
    let applied = 0;
    for (const edit of pendingEdits) {
      if (updated.includes(edit.original)) {
        updated = updated.replace(edit.original, edit.replacement);
        applied++;
      }
    }
    if (applied > 0) {
      setContent(updated);
      setPendingEdits([]);
      showToast({ message: `Applied ${applied} edit(s)`, type: 'success' });
    }
  }

  function dismissAllEdits() {
    setPendingEdits([]);
  }

  async function sendChatMessage() {
    if (!chatInput.trim() || chatLoading) return;

    const userMessage = chatInput.trim();
    setChatInput('');
    setChatMessages((prev) => [...prev, { role: 'user', content: userMessage }]);
    setChatLoading(true);
    setAgentStatus('thinking');
    setStageDetails({});
    setExpandedStage(null);

    try {
      const res = await fetch('/api/admin/blog/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          postId: post.id,
          message: userMessage,
          history: chatMessages,
          model: chatModel || undefined,
        }),
      });

      if (!res.ok) {
        setChatMessages((prev) => [
          ...prev,
          { role: 'assistant', content: 'Sorry, I encountered an error. Please try again.' },
        ]);
        setChatLoading(false);
        setAgentStatus(null);
        return;
      }

      const reader = res.body?.getReader();
      if (!reader) throw new Error('No readable stream');

      const decoder = new TextDecoder();
      let streamedEdits: EditSuggestion[] = [];
      let streamedMessage = '';

      let buffer = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          try {
            const event = JSON.parse(line.slice(6));
            if (event.type === 'status') {
              setAgentStatus(event.data);
            } else if (event.type === 'stage_detail') {
              const { stage, detail } = event.data as { stage: string; detail: string };
              setStageDetails((prev) => ({ ...prev, [stage]: detail }));
            } else if (event.type === 'edits') {
              streamedEdits = event.data;
            } else if (event.type === 'references') {
              // Add new verified references from agent
              const newRefs = event.data as Reference[];
              setReferences((prev) => {
                const existingUrls = new Set(prev.map((r) => r.url));
                const toAdd = newRefs.filter((r) => !existingUrls.has(r.url));
                const updated = [...prev, ...toAdd];
                return updated.map((r, i) => ({ ...r, marker: `[${i + 1}]` }));
              });
              if (!showRefPanel && newRefs.length > 0) setShowRefPanel(true);
            } else if (event.type === 'metadata') {
              // Apply metadata updates from agent
              const updates = event.data as MetadataUpdate[];
              for (const update of updates) {
                if (update.field === 'title') setTitle(String(update.value));
                else if (update.field === 'excerpt') setExcerpt(String(update.value));
                else if (update.field === 'slug') setSlug(String(update.value));
                else if (update.field === 'tags') {
                  const tagVal = Array.isArray(update.value) ? update.value.join(', ') : String(update.value);
                  setTags(tagVal);
                }
              }
            } else if (event.type === 'message') {
              streamedMessage = event.data;
            } else if (event.type === 'error') {
              streamedMessage = `Error: ${event.data}`;
            }
          } catch { /* ignore malformed lines */ }
        }
      }

      // Show edits as inline highlights in the editor
      if (streamedEdits.length > 0) {
        setPendingEdits(streamedEdits);
        setMode('edit');
      }

      setChatMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: streamedMessage || 'Done.',
        },
      ]);
    } catch {
      setChatMessages((prev) => [
        ...prev,
        { role: 'assistant', content: 'Connection error. Please try again.' },
      ]);
    }

    setChatLoading(false);
    setAgentStatus(null);
  }

  return (
    <div className="h-[calc(100vh-4rem)] flex flex-col">
      {/* Match preview typography to editor so switching modes doesn't jump */}
      <style>{`
        .blog-editor-preview .prose {
          font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;
          font-size: 0.875rem;
          line-height: 1.625;
        }
        .blog-editor-preview .prose :where(p, li, blockquote, dd, dt, td, th, figcaption, ol, ul) {
          line-height: 1.625;
        }
        .blog-editor-preview .prose :where(h1) {
          font-size: 1.25rem;
          line-height: 1.625;
          margin-top: 1.25em;
          margin-bottom: 0.5em;
        }
        .blog-editor-preview .prose :where(h2) {
          font-size: 1.125rem;
          line-height: 1.625;
          margin-top: 1.25em;
          margin-bottom: 0.5em;
        }
        .blog-editor-preview .prose :where(h3, h4) {
          font-size: 1rem;
          line-height: 1.625;
          margin-top: 1.25em;
          margin-bottom: 0.5em;
        }
      `}</style>
      {/* Header */}
      <div className="flex items-center justify-between px-1 py-3 shrink-0">
        <div className="flex items-center gap-3">
          <button onClick={onBack} className="text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h2 className="text-xl font-bold">{post.title}</h2>
            <div className="flex items-center gap-2 mt-1">
              <span className={`text-xs px-2 py-0.5 rounded-full ${STATUS_COLORS[post.status] || 'bg-gray-100 text-gray-700'}`}>
                {post.status}
              </span>
              {post.target_keyword && (
                <span className="text-xs text-muted-foreground">
                  Target: {post.target_keyword}
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="flex gap-2">
          {saveStatus === 'saving' && (
            <span className="text-xs text-muted-foreground flex items-center gap-1">
              <Loader2 className="h-3 w-3 animate-spin" /> Saving...
            </span>
          )}
          {saveStatus === 'saved' && (
            <span className="text-xs text-green-600 dark:text-green-400 flex items-center gap-1">
              <Check className="h-3 w-3" /> Saved
            </span>
          )}
          <Button variant="outline" onClick={savePost} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : null}
            Save
          </Button>
          {post.status !== 'published' && (
            <>
              <Button onClick={publishPost} disabled={publishing}>
                {publishing ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Check className="h-4 w-4 mr-1" />}
                Publish
              </Button>
              <Button variant="outline" onClick={rejectPost} className="text-red-600 border-red-200 hover:bg-red-50">
                <X className="h-4 w-4 mr-1" />
                Reject
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Editor + Chat side-by-side */}
      <div className="flex-1 flex gap-4 min-h-0">
        {/* Left: Editor panel */}
        <div className="flex-1 flex flex-col min-h-0 min-w-0 border border-border rounded-lg overflow-hidden">
          {/* Tab bar */}
          <div className="flex border-b border-border shrink-0">
            {([
              { key: 'title' as const, label: 'Title', icon: Type },
              { key: 'body' as const, label: 'Body', icon: FileEdit },
              { key: 'preview' as const, label: 'Preview', icon: Eye },
              { key: 'metadata' as const, label: 'Metadata', icon: Settings2 },
            ]).map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                onClick={() => setEditorTab(key)}
                className={`flex items-center gap-1.5 px-4 py-2 text-sm font-medium transition-colors ${
                  editorTab === key
                    ? 'bg-muted text-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            ))}

            {/* Generation info inline */}
            {post.llm_model && (
              <div className="ml-auto flex items-center gap-3 px-4 text-xs text-muted-foreground">
                <span>{post.llm_model}</span>
                {post.generation_tokens && <span>{post.generation_tokens.toLocaleString()} tokens</span>}
                {post.llm_cost && <span>${post.llm_cost.toFixed(4)}</span>}
              </div>
            )}
          </div>

          {/* ── Title tab ── */}
          {editorTab === 'title' && (
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              <div>
                <label className="block text-xs font-medium mb-1.5 text-muted-foreground">Title</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-border rounded-md text-lg font-semibold"
                  placeholder="Article title..."
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5 text-muted-foreground">Slug</label>
                <input
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  className="w-full px-3 py-2 border border-border rounded-md text-sm font-mono text-muted-foreground"
                  placeholder="article-slug"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5 text-muted-foreground">Excerpt</label>
                <textarea
                  value={excerpt}
                  onChange={(e) => setExcerpt(e.target.value)}
                  className="w-full px-3 py-2 border border-border rounded-md text-sm resize-none"
                  rows={3}
                  placeholder="Brief summary of the article..."
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5 text-muted-foreground">Tags</label>
                <input
                  value={tags}
                  onChange={(e) => setTags(e.target.value)}
                  className="w-full px-3 py-2 border border-border rounded-md text-sm"
                  placeholder="comma separated tags"
                />
              </div>
            </div>
          )}

          {/* ── Body tab ── */}
          {editorTab === 'body' && (
            <>
              {/* Edit/Preview toggle */}
              <div className="flex border-b border-border shrink-0">
                <button
                  onClick={() => setMode('preview')}
                  className={`flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium ${
                    mode === 'preview' ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Preview
                </button>
                <button
                  onClick={() => setMode('edit')}
                  className={`flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium ${
                    mode === 'edit' ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit
                </button>
              </div>

              {/* Suggestions bar */}
              {pendingEdits.length > 0 && (
                <div className="flex items-center justify-between px-4 py-1.5 border-b border-amber-200 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20 shrink-0">
                  <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
                    {pendingEdits.length} suggestion{pendingEdits.length !== 1 ? 's' : ''}
                  </span>
                  <div className="flex gap-2">
                    <button
                      onClick={acceptAllEdits}
                      className="text-xs text-green-600 hover:text-green-700 font-medium"
                    >
                      Accept all
                    </button>
                    <button
                      onClick={dismissAllEdits}
                      className="text-xs text-muted-foreground hover:text-foreground font-medium"
                    >
                      Dismiss all
                    </button>
                  </div>
                </div>
              )}

              {/* Content area */}
              <div className="flex-1 overflow-y-auto min-h-0 relative">
                {mode === 'preview' ? (
                  <div className="p-4 blog-editor-preview">
                    <MarkdownRenderer content={content} />
                  </div>
                ) : pendingEdits.length > 0 ? (
                  <DiffView
                    content={content}
                    edits={pendingEdits}
                    onAccept={acceptEdit}
                    onReject={rejectEdit}
                  />
                ) : (
                  <StyledMarkdownEditor
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder="Start writing..."
                  />
                )}
              </div>

              {/* Reference management panel */}
              <div className="border-t border-border shrink-0">
                <button
                  type="button"
                  onClick={() => setShowRefPanel(!showRefPanel)}
                  className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
                >
                  <span className="flex items-center gap-1.5">
                    <BookOpen className="h-3.5 w-3.5" />
                    References ({references.length})
                  </span>
                  <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showRefPanel ? 'rotate-180' : ''}`} />
                </button>
                {showRefPanel && (
                  <div className="px-3 pb-3 max-h-48 overflow-y-auto space-y-2">
                    {references.length > 0 ? (
                      <div className="space-y-1">
                        {references.map((ref, i) => (
                          <div key={i} className="flex items-start gap-2 group text-xs">
                            <span className="font-medium text-muted-foreground shrink-0 pt-0.5">{ref.marker}</span>
                            <div className="flex-1 min-w-0">
                              <a
                                href={ref.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-blue-500 hover:underline block truncate"
                                title={ref.url}
                              >
                                {ref.title}
                              </a>
                              <span className="text-muted-foreground/60 truncate block text-[10px]">{ref.url}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeReference(i)}
                              className="opacity-0 group-hover:opacity-100 transition-opacity text-red-400 hover:text-red-600 shrink-0 pt-0.5"
                              title="Remove reference"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[10px] text-muted-foreground/60 italic">No references yet. The AI agent can add verified references, or add them manually below.</p>
                    )}
                    {/* Add reference form */}
                    <div className="flex gap-1.5 pt-1 border-t border-border/50">
                      <input
                        value={newRefTitle}
                        onChange={(e) => setNewRefTitle(e.target.value)}
                        placeholder="Title"
                        className="flex-1 min-w-0 px-2 py-1 border border-border rounded text-[11px]"
                      />
                      <input
                        value={newRefUrl}
                        onChange={(e) => setNewRefUrl(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && addManualReference()}
                        placeholder="URL"
                        className="flex-1 min-w-0 px-2 py-1 border border-border rounded text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={addManualReference}
                        disabled={!newRefUrl.trim()}
                        className="px-2 py-1 rounded bg-primary/10 text-primary text-[11px] font-medium hover:bg-primary/20 disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {/* ── Preview tab — renders exactly like the live blog ── */}
          {editorTab === 'preview' && (
            <div className="flex-1 overflow-y-auto min-h-0 bg-background">
              <article className="max-w-2xl mx-auto px-4 py-8 sm:px-6">
                {/* Header */}
                <header className="mb-10">
                  <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground mb-4">
                    <span className="flex items-center gap-1">
                      <Clock className="w-4 h-4" />
                      {Math.max(1, Math.round((content || '').split(/\s+/).length / 250))} min read
                    </span>
                    <span className="flex items-center gap-1">
                      <Calendar className="w-4 h-4" />
                      {new Date(post.published_at || post.created_at).toLocaleDateString('en-US', {
                        year: 'numeric',
                        month: 'long',
                        day: 'numeric',
                      })}
                    </span>
                  </div>
                  <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-foreground mb-3">
                    {title || 'Untitled'}
                  </h1>
                  {excerpt && <p className="text-lg text-muted-foreground">{excerpt}</p>}
                  {tags && (
                    <div className="flex flex-wrap items-center gap-2 mt-4">
                      {tags.split(',').map((t) => t.trim()).filter(Boolean).map((tag) => (
                        <span
                          key={tag}
                          className="px-2.5 py-1 text-xs rounded-full bg-foreground/[0.07] text-muted-foreground font-medium"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </header>

                {/* Hero image */}
                <div className="mb-10 rounded-xl overflow-hidden border border-border bg-muted/30 aspect-[2/1]">
                  {imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={imageUrl}
                      alt={title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-muted-foreground/30">
                      <svg className="w-16 h-16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="m2.25 15.75 5.159-5.159a2.25 2.25 0 0 1 3.182 0l5.159 5.159m-1.5-1.5 1.409-1.409a2.25 2.25 0 0 1 3.182 0l2.909 2.909M3.75 21h16.5A2.25 2.25 0 0 0 22.5 18.75V5.25A2.25 2.25 0 0 0 20.25 3H3.75A2.25 2.25 0 0 0 1.5 5.25v13.5A2.25 2.25 0 0 0 3.75 21Z" />
                      </svg>
                    </div>
                  )}
                </div>

                {/* Content — inline [N] markers become clickable links */}
                <MarkdownRenderer
                  content={linkifyCitations((content || '').replace(/^#\s+.+\n+/, ''), references)}
                  className="prose-base sm:prose-lg prose-headings:text-foreground prose-p:text-muted-foreground prose-li:text-muted-foreground prose-strong:text-foreground prose-a:text-foreground prose-a:underline prose-a:underline-offset-2 hover:prose-a:text-foreground/70 prose-blockquote:border-foreground/20 prose-blockquote:text-muted-foreground prose-td:text-muted-foreground prose-th:text-foreground"
                />

                {/* References (if any) */}
                {references.length > 0 && (
                  <div className="mt-12 pt-8 border-t border-border">
                    <h2 className="text-xl font-bold text-foreground mb-4">References</h2>
                    <ol className="space-y-2 text-sm text-muted-foreground">
                      {references.map((ref, i) => (
                        <li key={i} className="flex gap-2">
                          <span className="font-medium text-foreground shrink-0">{ref.marker}</span>
                          <span>
                            {ref.title && <>{ref.title} — </>}
                            <a
                              href={ref.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-foreground underline underline-offset-2 hover:text-foreground/70 inline-flex items-center gap-1"
                            >
                              {ref.url}
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                {/* PaperSwipe CTA — same as live */}
                <div className="mt-12 p-6 rounded-xl border border-border bg-muted/30 text-center">
                  <h3 className="text-lg font-bold text-foreground mb-2">
                    Ready to put this into practice?
                  </h3>
                  <p className="text-sm text-muted-foreground mb-4 max-w-md mx-auto">
                    Discover the latest research in your field. Swipe through papers,
                    build your reading list, and stay ahead of the curve.
                  </p>
                  <span className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-foreground text-background font-semibold shadow-lg text-sm cursor-default">
                    Start Swiping
                  </span>
                </div>
              </article>
            </div>
          )}

          {/* ── Metadata tab ── */}
          {editorTab === 'metadata' && (
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* Hero image */}
              <div>
                <label className="block text-xs font-medium mb-1.5 text-muted-foreground">Hero Image</label>
                <div className="flex items-center gap-3">
                  {imageUrl ? (
                    <div className="relative group shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={imageUrl}
                        alt="Hero"
                        className="h-24 w-40 object-cover rounded border border-border"
                      />
                      <button
                        type="button"
                        onClick={() => setImageUrl('')}
                        className="absolute -top-1.5 -right-1.5 h-5 w-5 rounded-full bg-red-500 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ) : (
                    <div className="h-24 w-40 rounded border border-dashed border-border flex items-center justify-center shrink-0">
                      <ImageIcon className="h-6 w-6 text-muted-foreground/40" />
                    </div>
                  )}
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex gap-2">
                      <input
                        value={imageUrl}
                        onChange={(e) => setImageUrl(e.target.value)}
                        placeholder="Image URL or upload..."
                        className="flex-1 px-3 py-2 border border-border rounded-md text-sm min-w-0"
                      />
                      <input
                        ref={imageInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleImageUpload(file);
                          e.target.value = '';
                        }}
                      />
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => imageInputRef.current?.click()}
                        disabled={uploadingImage}
                        className="shrink-0"
                      >
                        {uploadingImage ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                      </Button>
                    </div>
                  </div>
                </div>
              </div>

              {/* SEO fields */}
              <div className="border-t border-border pt-4">
                <h4 className="text-xs font-semibold text-muted-foreground mb-3 uppercase tracking-wider">SEO</h4>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium mb-1.5 text-muted-foreground">Target Keyword</label>
                    <input
                      value={post.target_keyword || ''}
                      readOnly
                      className="w-full px-3 py-2 border border-border rounded-md text-sm bg-muted/50 text-muted-foreground"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1.5 text-muted-foreground">Meta Title</label>
                    <input
                      value={post.meta_title || title}
                      readOnly
                      className="w-full px-3 py-2 border border-border rounded-md text-sm bg-muted/50 text-muted-foreground"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1.5 text-muted-foreground">Meta Description</label>
                    <input
                      value={post.meta_description || excerpt}
                      readOnly
                      className="w-full px-3 py-2 border border-border rounded-md text-sm bg-muted/50 text-muted-foreground"
                    />
                  </div>
                </div>
              </div>

              {/* Generation info */}
              {post.llm_model && (
                <div className="border-t border-border pt-4">
                  <h4 className="text-xs font-semibold text-muted-foreground mb-3 uppercase tracking-wider">Generation</h4>
                  <div className="grid grid-cols-3 gap-3 text-sm">
                    <div>
                      <span className="block text-xs text-muted-foreground">Model</span>
                      <span className="font-medium">{post.llm_model}</span>
                    </div>
                    {post.generation_tokens && (
                      <div>
                        <span className="block text-xs text-muted-foreground">Tokens</span>
                        <span className="font-medium">{post.generation_tokens.toLocaleString()}</span>
                      </div>
                    )}
                    {post.llm_cost && (
                      <div>
                        <span className="block text-xs text-muted-foreground">Cost</span>
                        <span className="font-medium">${post.llm_cost.toFixed(4)}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Dates */}
              <div className="border-t border-border pt-4">
                <h4 className="text-xs font-semibold text-muted-foreground mb-3 uppercase tracking-wider">Dates</h4>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <span className="block text-xs text-muted-foreground">Created</span>
                    <span className="font-medium">{new Date(post.created_at).toLocaleDateString()}</span>
                  </div>
                  {post.published_at && (
                    <div>
                      <span className="block text-xs text-muted-foreground">Published</span>
                      <span className="font-medium">{new Date(post.published_at).toLocaleDateString()}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right: Chat Panel (fixed width) */}
        <div className="w-[380px] shrink-0 border border-border rounded-lg flex flex-col min-h-0">
          <div className="px-4 py-3 border-b border-border flex items-center gap-2 shrink-0">
            <MessageSquare className="h-4 w-4 text-primary" />
            <span className="text-sm font-medium">AI Review Chat</span>
            <select
              value={chatModel}
              onChange={(e) => { setChatModel(e.target.value); try { localStorage.setItem('blog-chat-model', e.target.value); } catch {} }}
              className="ml-auto text-xs px-2 py-1 border border-border rounded bg-card text-muted-foreground"
            >
              <option value="">gemini-2.5-flash</option>
              {chatModels.map((m) => (
                <option key={m.id} value={m.id}>{m.name || m.id}</option>
              ))}
            </select>
          </div>

          {/* Messages — single scroll */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-0">
            {chatMessages.length === 0 && (
              <div className="text-center py-8">
                <MessageSquare className="h-8 w-8 mx-auto mb-3 text-muted-foreground/50" />
                <p className="text-sm text-muted-foreground">
                  Ask the AI to review or edit this article
                </p>
                <div className="mt-3 space-y-1.5">
                  {[
                    'Make the intro more engaging',
                    'Improve SEO for the target keyword',
                    'Rewrite the conclusion with a stronger CTA',
                  ].map((suggestion) => (
                    <button
                      key={suggestion}
                      onClick={() => {
                        setChatInput(suggestion);
                      }}
                      className="block w-full text-xs text-muted-foreground hover:text-foreground border border-border rounded-md px-3 py-1.5 transition-colors"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {chatMessages.map((msg, i) => (
              <div key={i}>
                {/* Show expandable stage details BEFORE the last assistant message */}
                {msg.role === 'assistant' && i === chatMessages.length - 1 && !chatLoading && Object.keys(stageDetails).length > 0 && (
                  <div className="mb-1.5 ml-1 space-y-0.5">
                    {AGENT_STEPS.map((step) => {
                      const hasDetail = !!stageDetails[step.key];
                      if (!hasDetail) return null;
                      const isExpanded = expandedStage === step.key;
                      return (
                        <div key={step.key}>
                          <button
                            type="button"
                            onClick={() => setExpandedStage(isExpanded ? null : step.key)}
                            className="flex items-center gap-1.5 w-full px-2 py-0.5 rounded text-[10px] font-medium text-muted-foreground hover:bg-muted/50 cursor-pointer transition-colors"
                          >
                            <Check className="h-2.5 w-2.5 shrink-0" />
                            <span className="flex-1 text-left">{step.label}</span>
                            <ChevronDown className={`h-2.5 w-2.5 shrink-0 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                          </button>
                          {isExpanded && (
                            <div className="ml-4 mt-0.5 mb-1 px-2 py-1.5 rounded bg-muted/50 text-[10px] text-muted-foreground whitespace-pre-wrap leading-relaxed">
                              {stageDetails[step.key]}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
                <div className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${
                      msg.role === 'user'
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted'
                    }`}
                  >
                    {msg.role === 'assistant' ? (
                      <MarkdownRenderer content={msg.content} className="prose-xs [&_p]:my-1 [&_ul]:my-1 [&_ol]:my-1 [&_li]:my-0" />
                    ) : (
                      <div className="whitespace-pre-wrap">{msg.content}</div>
                    )}
                  </div>
                </div>
              </div>
            ))}

            {chatLoading && (
              <div className="space-y-1">
                {/* Pipeline step indicator — expandable */}
                {AGENT_STEPS.map((step) => {
                  const isActive = agentStatus === step.key;
                  const hasDetail = !!stageDetails[step.key];
                  // A step is done if it has detail and is not the active step
                  const isDone = hasDetail && !isActive;
                  const isExpanded = expandedStage === step.key;
                  // Don't show steps we haven't reached yet (and have no details)
                  if (!isActive && !isDone && !hasDetail) return null;
                  return (
                    <div key={step.key}>
                      <button
                        type="button"
                        onClick={() => hasDetail && setExpandedStage(isExpanded ? null : step.key)}
                        className={`flex items-center gap-1.5 w-full px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                          isActive
                            ? 'bg-primary/10 text-primary'
                            : isDone
                              ? 'text-muted-foreground hover:bg-muted/50'
                              : 'text-muted-foreground/50'
                        } ${hasDetail ? 'cursor-pointer' : 'cursor-default'}`}
                      >
                        {isActive && <Loader2 className="h-3 w-3 animate-spin shrink-0" />}
                        {isDone && <Check className="h-3 w-3 shrink-0" />}
                        <span className="flex-1 text-left">
                          {isActive ? (STATUS_LABELS[agentStatus!] || step.label) : step.label}
                        </span>
                        {hasDetail && (
                          <ChevronDown className={`h-3 w-3 shrink-0 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                        )}
                      </button>
                      {isExpanded && hasDetail && (
                        <div className="ml-5 mt-0.5 mb-1 px-2 py-1.5 rounded bg-muted/50 text-[10px] text-muted-foreground whitespace-pre-wrap leading-relaxed">
                          {stageDetails[step.key]}
                        </div>
                      )}
                    </div>
                  );
                })}
                {/* Show thinking indicator when no steps are visible yet */}
                {agentStatus && !AGENT_STEPS.some((s) => s.key === agentStatus || !!stageDetails[s.key]) && (
                  <div className="flex items-center gap-1.5 px-2 py-1 text-[11px] font-medium text-primary">
                    <Loader2 className="h-3 w-3 animate-spin shrink-0" />
                    {STATUS_LABELS[agentStatus] || agentStatus}
                  </div>
                )}
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          {/* Chat input — pinned to bottom */}
          <div className="border-t border-border p-3 shrink-0">
            <div className="flex gap-2">
              <input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && sendChatMessage()}
                placeholder="Ask about this article..."
                className="flex-1 px-3 py-2 border border-border rounded-md text-sm"
                disabled={chatLoading}
              />
              <Button
                size="sm"
                onClick={sendChatMessage}
                disabled={chatLoading || !chatInput.trim()}
              >
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Generate Article Dialog ─────────────────────────────────────────────────

function GenerateArticleDialog({
  onClose,
  showToast,
  onCreated,
}: {
  onClose: () => void;
  showToast: (props: ToastProps) => void;
  onCreated?: () => void;
}) {
  const [keyword, setKeyword] = useState('');
  const [model, setModel] = useState('');
  const [models, setModels] = useState<{ id: string; name: string }[]>([]);
  const [generating, setGenerating] = useState(false);

  // Fetch available models on mount
  useEffect(() => {
    fetch('/api/admin/blog/models')
      .then((r) => r.json())
      .then((d) => {
        if (d.models?.length) setModels(d.models);
      })
      .catch(() => {});
  }, []);

  async function handleGenerate() {
    if (!keyword.trim()) return;
    setGenerating(true);

    try {
      const createRes = await fetch('/api/admin/blog/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keyword: keyword.trim(), step: 'create', model: model || undefined }),
      });

      if (!createRes.ok) {
        const err = await createRes.json();
        throw new Error(err.error || 'Failed to create job');
      }

      const { jobId } = await createRes.json();

      // Fire-and-forget: start the LangGraph pipeline (runs ~2-3 min)
      fetch('/api/admin/blog/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ step: 'run', jobId }),
      }).catch(() => {});

      showToast({ message: 'Article generation started — pipeline running.', type: 'success' });
      onCreated?.();
      onClose();
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : 'Failed to create job',
        type: 'error',
      });
      setGenerating(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-card border border-border rounded-lg shadow-xl w-full max-w-md mx-4">
        <div className="p-6 space-y-4">
          <div>
            <h3 className="text-lg font-semibold">Generate Article</h3>
            <p className="text-sm text-muted-foreground mt-1">
              Enter a target keyword and the AI will generate a full article with images and citations.
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Target Keyword</label>
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && !generating && handleGenerate()}
              placeholder="e.g. how to read research papers effectively"
              className="w-full px-3 py-2 border border-border rounded-md text-sm"
              disabled={generating}
              autoFocus
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Model</label>
            <select
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="w-full px-3 py-2 border border-border rounded-md text-sm bg-card"
              disabled={generating}
            >
              <option value="">Default (gemini-2.5-flash)</option>
              {models.map((m) => (
                <option key={m.id} value={m.id}>{m.name || m.id}</option>
              ))}
            </select>
          </div>

          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={onClose} disabled={generating}>
              Cancel
            </Button>
            <Button onClick={handleGenerate} disabled={generating || !keyword.trim()}>
              {generating ? (
                <Loader2 className="h-4 w-4 animate-spin mr-1" />
              ) : (
                <RefreshCw className="h-4 w-4 mr-1" />
              )}
              {generating ? 'Generating...' : 'Generate'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

