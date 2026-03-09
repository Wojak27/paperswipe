'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import {
  FileText, Search, MessageSquare, ArrowLeft, Send, Check, X,
  RefreshCw, Eye, Edit3, Trash2, Plus, Loader2, ExternalLink,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast, type ToastProps } from '@/components/ui/toast';
import StyledMarkdownEditor from '@/components/markdown-editor/StyledMarkdownEditor';
import type { EditorHighlight } from '@/components/markdown-editor/StyledMarkdownEditor';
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

interface Keyword {
  id: string;
  keyword: string;
  source: string;
  priority_score: number;
  status: string;
  created_at: string;
}

interface EditSuggestion {
  original: string;
  replacement: string;
  reason: string;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

const AGENT_STEPS = [
  { key: 'searching_articles', label: 'Search' },
  { key: 'analyzing', label: 'Analyze' },
  { key: 'suggesting', label: 'Suggest' },
  { key: 'responding', label: 'Respond' },
] as const;

type Tab = 'review' | 'all' | 'keywords';

const STATUS_COLORS: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-700',
  review: 'bg-amber-100 text-amber-700',
  approved: 'bg-blue-100 text-blue-700',
  published: 'bg-green-100 text-green-700',
  rejected: 'bg-red-100 text-red-700',
};

export default function AdminBlogPage() {
  const [tab, setTab] = useState<Tab>('review');
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [keywords, setKeywords] = useState<Keyword[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedPost, setSelectedPost] = useState<BlogPost | null>(null);
  const [showGenerateDialog, setShowGenerateDialog] = useState(false);
  const { showToast } = useToast();

  // Fetch data based on active tab
  useEffect(() => {
    if (tab === 'keywords') {
      fetchKeywords();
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
        />
      )}

      {/* Tabs */}
      <div className="flex gap-1 border-b border-border">
        {[
          { key: 'review' as Tab, label: 'Review Queue', icon: FileText },
          { key: 'all' as Tab, label: 'All Posts', icon: Eye },
          { key: 'keywords' as Tab, label: 'Keywords', icon: Search },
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
      if (res.ok) {
        showToast({ message: 'Generation job created', type: 'success' });
      } else {
        showToast({ message: 'Failed to start generation', type: 'error' });
      }
    } catch {
      showToast({ message: 'Failed to start generation', type: 'error' });
    }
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
                <th className="px-4 py-3 text-right text-sm font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {keywords.map((kw) => (
                <tr key={kw.id} className="hover:bg-muted/50">
                  <td className="px-4 py-3 text-sm font-medium">{kw.keyword}</td>
                  <td className="px-4 py-3 text-sm text-muted-foreground">{kw.source}</td>
                  <td className="px-4 py-3 text-sm text-muted-foreground">
                    {kw.priority_score.toFixed(2)}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-1 rounded-full ${STATUS_COLORS[kw.status] || 'bg-gray-100 text-gray-700'}`}>
                      {kw.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {kw.status === 'queued' && (
                      <Button variant="outline" size="sm" onClick={() => triggerGeneration(kw.id)}>
                        Generate
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ─── Article Editor ──────────────────────────────────────────────────────────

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
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);

  // Chat state
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [agentStatus, setAgentStatus] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Model selection for chat
  const [chatModel, setChatModel] = useState('');
  const [chatModels, setChatModels] = useState<{ id: string; name: string }[]>([]);

  // Inline edit suggestions (shown in editor, not chat)
  const [pendingEdits, setPendingEdits] = useState<EditSuggestion[]>([]);
  const [activeEditPopover, setActiveEditPopover] = useState<{
    index: number;
    rect: DOMRect;
  } | null>(null);
  const editorContainerRef = useRef<HTMLDivElement>(null);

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
        body: JSON.stringify({ title, slug, excerpt, tags: tags.split(',').map((t) => t.trim()).filter(Boolean), content }),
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
    searching_articles: 'Searching existing articles...',
    analyzing: 'Analyzing content...',
    suggesting: 'Generating edit suggestions...',
    responding: 'Writing response...',
    done: '',
  };

  // Inline edit functions
  function acceptEdit(editIndex: number) {
    const edit = pendingEdits[editIndex];
    if (!edit) return;
    if (content.includes(edit.original)) {
      setContent(content.replace(edit.original, edit.replacement));
      setPendingEdits((prev) => prev.filter((_, i) => i !== editIndex));
      setActiveEditPopover(null);
      showToast({ message: 'Edit applied', type: 'success' });
    } else {
      showToast({ message: 'Could not find original text in article', type: 'error' });
    }
  }

  function rejectEdit(editIndex: number) {
    setPendingEdits((prev) => prev.filter((_, i) => i !== editIndex));
    setActiveEditPopover(null);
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
      setActiveEditPopover(null);
      showToast({ message: `Applied ${applied} edit(s)`, type: 'success' });
    }
  }

  function dismissAllEdits() {
    setPendingEdits([]);
    setActiveEditPopover(null);
  }

  const editorHighlights: EditorHighlight[] = pendingEdits.map((edit, i) => ({
    original: edit.original,
    index: i,
  }));

  const handleHighlightClick = useCallback((index: number, rect: DOMRect) => {
    setActiveEditPopover((prev) =>
      prev?.index === index ? null : { index, rect },
    );
  }, []);

  async function sendChatMessage() {
    if (!chatInput.trim() || chatLoading) return;

    const userMessage = chatInput.trim();
    setChatInput('');
    setChatMessages((prev) => [...prev, { role: 'user', content: userMessage }]);
    setChatLoading(true);
    setAgentStatus('thinking');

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
            } else if (event.type === 'edits') {
              streamedEdits = event.data;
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
        <div className="flex-1 flex flex-col min-h-0 min-w-0">
          {/* Metadata (compact) */}
          <div className="border border-border rounded-lg p-3 space-y-2 shrink-0 mb-3">
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1 text-muted-foreground">Title</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-2 py-1.5 border border-border rounded-md text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1 text-muted-foreground">Slug</label>
                <input
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  className="w-full px-2 py-1.5 border border-border rounded-md text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1 text-muted-foreground">Tags</label>
                <input
                  value={tags}
                  onChange={(e) => setTags(e.target.value)}
                  className="w-full px-2 py-1.5 border border-border rounded-md text-sm"
                  placeholder="comma separated"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1 text-muted-foreground">Excerpt</label>
              <input
                value={excerpt}
                onChange={(e) => setExcerpt(e.target.value)}
                className="w-full px-2 py-1.5 border border-border rounded-md text-sm"
              />
            </div>
          </div>

          {/* Content editor — fills remaining height */}
          <div className="flex-1 flex flex-col min-h-0 border border-border rounded-lg overflow-hidden">
            {/* Edit/Preview toggle */}
            <div className="flex border-b border-border shrink-0">
              <button
                onClick={() => setMode('preview')}
                className={`flex items-center gap-1.5 px-4 py-2 text-sm font-medium ${
                  mode === 'preview' ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Eye className="h-4 w-4" />
                Preview
              </button>
              <button
                onClick={() => setMode('edit')}
                className={`flex items-center gap-1.5 px-4 py-2 text-sm font-medium ${
                  mode === 'edit' ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Edit3 className="h-4 w-4" />
                Edit
              </button>

              {/* Generation info inline */}
              {post.llm_model && (
                <div className="ml-auto flex items-center gap-3 px-4 text-xs text-muted-foreground">
                  <span>{post.llm_model}</span>
                  {post.generation_tokens && <span>{post.generation_tokens.toLocaleString()} tokens</span>}
                  {post.llm_cost && <span>${post.llm_cost.toFixed(4)}</span>}
                </div>
              )}
            </div>

            {/* Pending edits bar */}
            {pendingEdits.length > 0 && (
              <div className="flex items-center justify-between px-4 py-2 bg-amber-50 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-800 shrink-0">
                <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
                  {pendingEdits.length} suggestion{pendingEdits.length !== 1 ? 's' : ''} — click highlighted text to review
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

            {/* Content area — single scroll */}
            <div ref={editorContainerRef} className="flex-1 overflow-y-auto min-h-0 relative">
              {mode === 'preview' ? (
                <div className="p-4 blog-editor-preview">
                  <MarkdownRenderer content={content} />
                </div>
              ) : (
                <StyledMarkdownEditor
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Start writing..."
                  highlights={editorHighlights}
                  onHighlightClick={handleHighlightClick}
                />
              )}

              {/* Edit popover */}
              {activeEditPopover && pendingEdits[activeEditPopover.index] && editorContainerRef.current && (() => {
                const edit = pendingEdits[activeEditPopover.index];
                const containerRect = editorContainerRef.current!.getBoundingClientRect();
                const top = activeEditPopover.rect.bottom - containerRect.top + editorContainerRef.current!.scrollTop + 4;
                const left = Math.max(
                  8,
                  Math.min(
                    activeEditPopover.rect.left - containerRect.left,
                    containerRect.width - 320,
                  ),
                );
                return (
                  <div
                    className="absolute z-50 w-[300px] bg-card border border-border rounded-lg shadow-lg overflow-hidden"
                    style={{ top, left }}
                  >
                    <div className="px-3 py-2 bg-red-50 dark:bg-red-950/30 border-b border-border">
                      <div className="text-[10px] font-medium text-red-500 mb-0.5">ORIGINAL</div>
                      <div className="text-xs font-mono text-red-600 dark:text-red-400 whitespace-pre-wrap max-h-20 overflow-y-auto">
                        {edit.original.length > 300 ? edit.original.slice(0, 300) + '...' : edit.original}
                      </div>
                    </div>
                    <div className="px-3 py-2 bg-green-50 dark:bg-green-950/30 border-b border-border">
                      <div className="text-[10px] font-medium text-green-500 mb-0.5">REPLACEMENT</div>
                      <div className="text-xs font-mono text-green-600 dark:text-green-400 whitespace-pre-wrap max-h-20 overflow-y-auto">
                        {edit.replacement.length > 300 ? edit.replacement.slice(0, 300) + '...' : edit.replacement}
                      </div>
                    </div>
                    <div className="flex items-center justify-between px-3 py-2 bg-muted/50">
                      <span className="text-xs text-muted-foreground italic truncate mr-2">{edit.reason}</span>
                      <div className="flex gap-1 shrink-0">
                        <button
                          onClick={() => acceptEdit(activeEditPopover.index)}
                          className="p-1.5 rounded hover:bg-green-100 dark:hover:bg-green-900/30 text-green-600"
                          title="Accept"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => rejectEdit(activeEditPopover.index)}
                          className="p-1.5 rounded hover:bg-red-100 dark:hover:bg-red-900/30 text-red-600"
                          title="Reject"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Citations at bottom of editor */}
            {post.citations && post.citations.length > 0 && (
              <div className="border-t border-border p-3 shrink-0 max-h-32 overflow-y-auto">
                <h3 className="text-xs font-medium mb-2 text-muted-foreground">Sources ({post.citations.length})</h3>
                <div className="space-y-1">
                  {post.citations.map((c: any, i: number) => (
                    <div key={i} className="text-xs text-muted-foreground flex gap-2">
                      <span className="font-medium shrink-0">{c.marker || `[${i + 1}]`}</span>
                      <a href={c.url} target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:underline truncate">
                        {c.title || c.url}
                      </a>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Chat Panel (fixed width) */}
        <div className="w-[380px] shrink-0 border border-border rounded-lg flex flex-col min-h-0">
          <div className="px-4 py-3 border-b border-border flex items-center gap-2 shrink-0">
            <MessageSquare className="h-4 w-4 text-primary" />
            <span className="text-sm font-medium">AI Review Chat</span>
            <select
              value={chatModel}
              onChange={(e) => setChatModel(e.target.value)}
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
              <div className="space-y-2">
                {/* Pipeline step indicator */}
                <div className="flex items-center gap-1 px-1">
                  {AGENT_STEPS.map((step, i) => {
                    const stepKeys = AGENT_STEPS.map((s) => s.key);
                    const currentIdx = agentStatus ? stepKeys.indexOf(agentStatus as typeof stepKeys[number]) : -1;
                    const stepIdx = i;
                    const isActive = stepIdx === currentIdx;
                    const isDone = stepIdx < currentIdx;
                    // Hide "Suggest" step if we haven't reached it and are past analyze
                    if (step.key === 'suggesting' && currentIdx > 1 && !isDone && !isActive) return null;
                    return (
                      <div key={step.key} className="flex items-center gap-1">
                        {i > 0 && (
                          <div className={`w-3 h-px ${isDone ? 'bg-primary' : 'bg-border'}`} />
                        )}
                        <div
                          className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium ${
                            isActive
                              ? 'bg-primary/10 text-primary'
                              : isDone
                                ? 'text-primary'
                                : 'text-muted-foreground/50'
                          }`}
                        >
                          {isActive && <Loader2 className="h-2.5 w-2.5 animate-spin" />}
                          {isDone && <Check className="h-2.5 w-2.5" />}
                          {step.label}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="flex justify-start">
                  <div className="bg-muted rounded-lg px-3 py-2 flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {agentStatus && (
                      <span className="text-xs text-muted-foreground">
                        {STATUS_LABELS[agentStatus] || agentStatus}
                      </span>
                    )}
                  </div>
                </div>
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
}: {
  onClose: () => void;
  showToast: (props: ToastProps) => void;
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

      showToast({ message: 'Generation job created. It will be processed by the next cron run.', type: 'success' });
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

