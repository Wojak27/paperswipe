'use client';

import { useState, useEffect, useRef } from 'react';
import {
  FileText, Search, MessageSquare, ArrowLeft, Send, Check, X,
  RefreshCw, Eye, Edit3, Trash2, Plus, Loader2, ExternalLink,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast, type ToastProps } from '@/components/ui/toast';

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

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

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
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Editable fields
  const [title, setTitle] = useState(post.title);
  const [slug, setSlug] = useState(post.slug);
  const [excerpt, setExcerpt] = useState(post.excerpt);
  const [tags, setTags] = useState(post.tags.join(', '));
  const [content, setContent] = useState(post.content);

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

  async function sendChatMessage() {
    if (!chatInput.trim() || chatLoading) return;

    const userMessage = chatInput.trim();
    setChatInput('');
    setChatMessages((prev) => [...prev, { role: 'user', content: userMessage }]);
    setChatLoading(true);

    try {
      const res = await fetch('/api/admin/blog/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          postId: post.id,
          message: userMessage,
          history: chatMessages,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setChatMessages((prev) => [...prev, { role: 'assistant', content: data.reply }]);

        // If there are suggested edits, apply them to content
        if (data.suggestedEdits && data.suggestedEdits.length > 0) {
          let updated = content;
          for (const edit of data.suggestedEdits) {
            if (updated.includes(edit.original)) {
              updated = updated.replace(edit.original, edit.replacement);
            }
          }
          if (updated !== content) {
            setContent(updated);
            showToast({ message: `Applied ${data.suggestedEdits.length} edit(s)`, type: 'success' });
          }
        }
      } else {
        setChatMessages((prev) => [
          ...prev,
          { role: 'assistant', content: 'Sorry, I encountered an error. Please try again.' },
        ]);
      }
    } catch {
      setChatMessages((prev) => [
        ...prev,
        { role: 'assistant', content: 'Connection error. Please try again.' },
      ]);
    }

    setChatLoading(false);
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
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

      {/* Editor + Chat split */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4" style={{ minHeight: '70vh' }}>
        {/* Left: Editor (60%) */}
        <div className="lg:col-span-3 space-y-4">
          {/* Metadata */}
          <div className="border border-border rounded-lg p-4 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium mb-1">Title</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-border rounded-md text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Slug</label>
                <input
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  className="w-full px-3 py-2 border border-border rounded-md text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Tags (comma separated)</label>
              <input
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                className="w-full px-3 py-2 border border-border rounded-md text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Excerpt</label>
              <textarea
                value={excerpt}
                onChange={(e) => setExcerpt(e.target.value)}
                rows={2}
                className="w-full px-3 py-2 border border-border rounded-md text-sm resize-none"
              />
            </div>
            {post.image_url && (
              <div>
                <label className="block text-sm font-medium mb-1">Hero Image</label>
                <img
                  src={post.image_url}
                  alt="Hero"
                  className="w-full max-h-40 object-cover rounded-md"
                />
              </div>
            )}
          </div>

          {/* Content toggle */}
          <div className="border border-border rounded-lg overflow-hidden">
            <div className="flex border-b border-border">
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
            </div>
            <div className="p-4" style={{ minHeight: '400px', maxHeight: '60vh', overflow: 'auto' }}>
              {mode === 'preview' ? (
                <div className="prose prose-sm max-w-none dark:prose-invert">
                  <MarkdownPreview content={content} />
                </div>
              ) : (
                <textarea
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  className="w-full h-full min-h-[400px] font-mono text-sm p-0 border-0 outline-none resize-none bg-transparent"
                  spellCheck={false}
                />
              )}
            </div>
          </div>

          {/* Citations */}
          {post.citations && post.citations.length > 0 && (
            <div className="border border-border rounded-lg p-4">
              <h3 className="text-sm font-medium mb-3">Sources ({post.citations.length})</h3>
              <div className="space-y-2">
                {post.citations.map((c: any, i: number) => (
                  <div key={i} className="text-sm text-muted-foreground flex gap-2">
                    <span className="font-medium shrink-0">{c.marker || `[${i + 1}]`}</span>
                    <a href={c.url} target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:underline truncate">
                      {c.title || c.url}
                    </a>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Generation info */}
          {post.llm_model && (
            <div className="text-xs text-muted-foreground flex items-center gap-3 px-1">
              <span>{post.llm_model}</span>
              {post.generation_tokens && <span>{post.generation_tokens.toLocaleString()} tokens</span>}
              {post.llm_cost && <span>${post.llm_cost.toFixed(4)}</span>}
              <span>{new Date(post.created_at).toLocaleString()}</span>
            </div>
          )}
        </div>

        {/* Right: Chat Panel (40%) */}
        <div className="lg:col-span-2 border border-border rounded-lg flex flex-col" style={{ maxHeight: '80vh' }}>
          <div className="px-4 py-3 border-b border-border flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-primary" />
            <span className="text-sm font-medium">AI Review Chat</span>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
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
              <div
                key={i}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${
                    msg.role === 'user'
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted'
                  }`}
                >
                  <div className="whitespace-pre-wrap">{msg.content}</div>
                </div>
              </div>
            ))}

            {chatLoading && (
              <div className="flex justify-start">
                <div className="bg-muted rounded-lg px-3 py-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                </div>
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          {/* Chat input */}
          <div className="border-t border-border p-3">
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
  const [generating, setGenerating] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  async function handleGenerate() {
    if (!keyword.trim()) return;
    setGenerating(true);

    try {
      // Step 1: Create keyword + generation job
      setStatus('Creating keyword and job...');
      const createRes = await fetch('/api/admin/blog/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keyword: keyword.trim(), step: 'create' }),
      });

      if (!createRes.ok) {
        const err = await createRes.json();
        throw new Error(err.error || 'Failed to create job');
      }

      // Step 2: Run each generation step sequentially via the admin endpoint
      const steps = ['Generating outline', 'Writing article', 'Adding citations', 'Generating image', 'Finalizing'];
      for (let i = 0; i < steps.length; i++) {
        setStatus(`${steps[i]}... (${i + 1}/${steps.length})`);
        const stepRes = await fetch('/api/admin/blog/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ step: 'run' }),
        });

        if (!stepRes.ok) {
          throw new Error(`Failed at: ${steps[i]}`);
        }

        const stepData = await stepRes.json();
        if (stepData.error) {
          throw new Error(`${steps[i]}: ${stepData.error}`);
        }
        if (!stepData.processed) {
          break; // No more steps to process
        }
      }

      setStatus(null);
      showToast({ message: 'Article generated! Check the Review Queue.', type: 'success' });
      onClose();
    } catch (err) {
      setStatus(null);
      showToast({
        message: err instanceof Error ? err.message : 'Generation failed',
        type: 'error',
      });
    }
    setGenerating(false);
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

          {status && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground bg-muted rounded-md px-3 py-2">
              <Loader2 className="h-4 w-4 animate-spin shrink-0" />
              {status}
            </div>
          )}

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

// ─── Simple Markdown Preview ─────────────────────────────────────────────────

function MarkdownPreview({ content }: { content: string }) {
  // Basic markdown rendering — converts common patterns to HTML
  const html = content
    // Headers
    .replace(/^### (.+)$/gm, '<h3>$1</h3>')
    .replace(/^## (.+)$/gm, '<h2>$1</h2>')
    .replace(/^# (.+)$/gm, '<h1>$1</h1>')
    // Bold & italic
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    // Links
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" class="text-primary underline">$1</a>')
    // Code blocks
    .replace(/```[\s\S]*?```/g, (match) => {
      const code = match.replace(/```\w*\n?/, '').replace(/```$/, '');
      return `<pre class="bg-muted p-3 rounded-md text-xs overflow-x-auto"><code>${code}</code></pre>`;
    })
    // Inline code
    .replace(/`([^`]+)`/g, '<code class="bg-muted px-1 py-0.5 rounded text-xs">$1</code>')
    // Horizontal rule
    .replace(/^---$/gm, '<hr class="my-4 border-border" />')
    // Lists
    .replace(/^- (.+)$/gm, '<li>$1</li>')
    // Paragraphs (double newlines)
    .replace(/\n\n/g, '</p><p>')
    // Single newlines within paragraphs
    .replace(/\n/g, '<br/>');

  return (
    <div
      dangerouslySetInnerHTML={{ __html: `<p>${html}</p>` }}
    />
  );
}
