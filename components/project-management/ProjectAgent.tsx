"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import {
  Loader2,
  Plus,
  Trash2,
  ChevronDown,
  X,
  Check,
  Lock,
  Sparkles,
  RotateCw,
  FileText,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { useToast } from "@/components/ui/toast";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import { contextUsagePercent } from "@/lib/llm/token-estimate";
import type { ProjectContext } from "@/lib/llm/gemini";

interface AgentSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  messageCount: number;
  summary: string | null;
  createdAt: string;
  updatedAt: string;
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

interface PendingNote {
  title: string;
  content: string;
}

interface ProjectAgentProps {
  projectId: string;
  userTier: "free" | "pro" | "lifetime" | "ultra";
  papers: Array<{
    id: string;
    title?: string;
    display_name?: string;
    authorships?: Array<{ author?: { display_name?: string }; display_name?: string }>;
    abstract?: string;
    topics?: Array<{ display_name: string }>;
  }>;
  projectName: string;
  onNoteSaved?: () => void;
  currentPaperId?: string | null;
  initialSessionId?: string | null;
  onSessionChange?: (sessionId: string | null) => void;
}

const DEFAULT_WELCOME: ChatMessage = {
  role: "assistant",
  content:
    "Hello! I'm your project research assistant. I can help you synthesize findings across your papers, compare methodologies, identify gaps, and draft literature reviews. What would you like to explore?",
};

function formatRelativeTime(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString();
}

function ContextUsageBar({
  percent,
  onSummarize,
  isSummarizing,
}: {
  percent: number;
  onSummarize: () => void;
  isSummarizing: boolean;
}) {
  if (percent < 50) return null;
  const color =
    percent > 85
      ? "bg-red-500"
      : percent > 70
        ? "bg-amber-500"
        : "bg-emerald-500";
  return (
    <div className="px-3 py-1.5 border-b border-border flex items-center gap-2">
      <span className="text-[10px] text-muted-foreground whitespace-nowrap">
        Context: {Math.round(percent)}%
      </span>
      <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
        <div
          className={`h-full ${color} rounded-full transition-all`}
          style={{ width: `${percent}%` }}
        />
      </div>
      {percent > 70 && (
        <button
          onClick={onSummarize}
          disabled={isSummarizing}
          className="text-[10px] text-amber-400 hover:text-amber-300 whitespace-nowrap disabled:opacity-50"
        >
          {isSummarizing ? "Summarizing..." : "Summarize"}
        </button>
      )}
    </div>
  );
}

export default function ProjectAgent({
  projectId,
  userTier,
  papers,
  projectName,
  onNoteSaved,
  currentPaperId,
  initialSessionId,
  onSessionChange,
}: ProjectAgentProps) {
  const { showToast } = useToast();
  const isUltra = userTier === "ultra";

  // Session state
  const [sessions, setSessions] = useState<AgentSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [sessionsLoaded, setSessionsLoaded] = useState(false);

  // Chat state
  const [messages, setMessages] = useState<ChatMessage[]>([DEFAULT_WELCOME]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [pendingNote, setPendingNote] = useState<PendingNote | null>(null);
  const [savingNote, setSavingNote] = useState(false);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [sessionSummary, setSessionSummary] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);

  const inputRef = useRef<HTMLInputElement>(null);

  // Context usage
  const contextPercent = useMemo(
    () => contextUsagePercent(messages),
    [messages],
  );

  // Build project context for the LLM
  const projectContext = useMemo((): ProjectContext => {
    return {
      projectName: projectName || "Untitled Project",
      papers: papers.map((p) => {
        const authors = (p.authorships || [])
          .slice(0, 3)
          .map((a) => a?.author?.display_name || a?.display_name || "")
          .filter(Boolean)
          .join(", ");
        const hasMore = (p.authorships?.length || 0) > 3;
        return {
          title: p.title || p.display_name || "",
          authors: authors + (hasMore ? " et al." : ""),
          abstract: (p.abstract || "").slice(0, 200) + ((p.abstract?.length || 0) > 200 ? "..." : ""),
          topics: (p.topics || []).slice(0, 3).map((t) => t.display_name),
          isCurrent: p.id === currentPaperId,
        };
      }),
    };
  }, [papers, projectName, currentPaperId]);

  // Derive the short workId that AnnotatedPdfViewer uses (strips OpenAlex URL prefix)
  const currentWorkId = useMemo(
    () => currentPaperId?.replace(/^https:\/\/openalex\.org\//, "") || null,
    [currentPaperId],
  );

  // Read cached PDF text for the currently viewed paper (extracted by AnnotatedPdfViewer)
  const [pdfText, setPdfText] = useState<string | null>(null);
  useEffect(() => {
    if (!currentWorkId) {
      setPdfText(null);
      return;
    }
    try {
      const cached = localStorage.getItem(`pdf_text_cache_${currentWorkId}`);
      setPdfText(cached || null);
    } catch {
      setPdfText(null);
    }
  }, [currentWorkId]);

  // Scroll to bottom when messages change — use direct scrollTop to avoid
  // scrollIntoView which scrolls ALL ancestor scrollable containers and
  // pushes the entire layout upward.
  useEffect(() => {
    const container = messagesContainerRef.current;
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  }, [messages, status]);

  // Notify parent when active session changes (for URL sync)
  const onSessionChangeRef = useRef(onSessionChange);
  useEffect(() => { onSessionChangeRef.current = onSessionChange; }, [onSessionChange]);
  useEffect(() => {
    onSessionChangeRef.current?.(activeSessionId);
  }, [activeSessionId]);

  // Load sessions on mount
  useEffect(() => {
    if (!isUltra || sessionsLoaded) return;

    (async () => {
      try {
        const res = await fetch(
          `/api/agent-sessions?projectId=${projectId}`,
        );
        if (!res.ok) return;
        const { sessions: data } = await res.json();
        setSessions(data || []);

        // Prefer restoring from URL param, then most recent
        if (data && data.length > 0) {
          const targetId = initialSessionId && data.some((s: AgentSession) => s.id === initialSessionId)
            ? initialSessionId
            : data[0].id;
          await loadSession(targetId);
        }
      } catch (e) {
        console.warn("Failed to load agent sessions:", e);
      } finally {
        setSessionsLoaded(true);
      }
    })();
  }, [isUltra, projectId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Load a specific session's messages
  const loadSession = useCallback(
    async (sessionId: string) => {
      try {
        const res = await fetch(
          `/api/agent-sessions?projectId=${projectId}`,
        );
        if (!res.ok) return;
        const { sessions: data } = await res.json();
        const session = data?.find((s: AgentSession) => s.id === sessionId);
        if (!session) return;

        setActiveSessionId(sessionId);
        setSessionSummary(session.summary || null);

        if (session.messages && session.messages.length > 0) {
          setMessages(session.messages);
        } else {
          setMessages([DEFAULT_WELCOME]);
        }
      } catch (e) {
        console.warn("Failed to load session:", e);
      }
    },
    [projectId],
  );

  // Save session messages
  const saveSession = useCallback(
    async (
      sessionId: string,
      msgs: ChatMessage[],
      title?: string,
    ) => {
      try {
        // Cache locally
        sessionStorage.setItem(
          `agent_session_${sessionId}`,
          JSON.stringify(msgs),
        );

        await fetch("/api/agent-sessions", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId,
            messages: msgs,
            ...(title ? { title } : {}),
          }),
        });
      } catch (e) {
        console.warn("Failed to save agent session:", e);
      }
    },
    [],
  );

  // Create a new session
  const createNewSession = useCallback(
    async (summary?: string) => {
      try {
        const res = await fetch("/api/agent-sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            projectId,
            title: "New conversation",
            summary: summary || undefined,
          }),
        });
        if (!res.ok) return null;
        const { session } = await res.json();

        const newSession: AgentSession = {
          id: session.id,
          title: session.title,
          messages: [],
          messageCount: 0,
          summary: session.summary || null,
          createdAt: session.created_at,
          updatedAt: session.updated_at,
        };

        setSessions((prev) => [newSession, ...prev]);
        setActiveSessionId(session.id);
        setSessionSummary(summary || null);
        setMessages([DEFAULT_WELCOME]);
        setPendingNote(null);
        setInput("");

        return session.id as string;
      } catch (e) {
        console.warn("Failed to create session:", e);
        return null;
      }
    },
    [projectId],
  );

  // Delete a session
  const deleteSession = useCallback(
    async (sessionId: string) => {
      try {
        await fetch("/api/agent-sessions", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId }),
        });

        setSessions((prev) => prev.filter((s) => s.id !== sessionId));
        sessionStorage.removeItem(`agent_session_${sessionId}`);

        if (activeSessionId === sessionId) {
          setActiveSessionId(null);
          setMessages([DEFAULT_WELCOME]);
          setSessionSummary(null);
        }

        showToast({ message: "Conversation deleted", type: "success" });
      } catch {
        showToast({ message: "Failed to delete conversation", type: "error" });
      }
    },
    [activeSessionId, showToast],
  );

  // Chat submit
  const handleSubmit = useCallback(
    async (e?: React.FormEvent) => {
      e?.preventDefault();
      const userMessage = input.trim();
      if (!userMessage || isLoading) return;

      // Create a session if needed
      let sessionId = activeSessionId;
      if (!sessionId) {
        sessionId = await createNewSession();
        if (!sessionId) {
          showToast({ message: "Failed to create conversation", type: "error" });
          return;
        }
      }

      setInput("");
      const updatedMessages: ChatMessage[] = [
        ...messages,
        { role: "user", content: userMessage },
      ];
      setMessages(updatedMessages);
      setIsLoading(true);
      setStatus(null);

      try {
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: updatedMessages,
            pdfText: pdfText || undefined,
            projectContext,
            projectId,
            agentMode: true,
          }),
        });

        if (!response.ok) {
          let errorMessage = "Failed to get response";
          try {
            const errorData = await response.json();
            errorMessage = errorData.error || errorMessage;
          } catch {
            errorMessage = `Server Error (${response.status})`;
          }
          throw new Error(errorMessage);
        }

        if (!response.body) throw new Error("No response body");

        // Add placeholder assistant message
        setMessages((prev) => [...prev, { role: "assistant", content: "" }]);

        // Stream response
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let done = false;
        let streamedResponse = "";

        while (!done) {
          const { value, done: doneReading } = await reader.read();
          done = doneReading;
          const chunkValue = decoder.decode(value, { stream: true });
          streamedResponse += chunkValue;

          // Extract status messages
          let displayContent = streamedResponse;
          const statusRegex = /<<STATUS:(.*?)>>/g;
          let lastStatus: string | null = null;
          let match;
          while ((match = statusRegex.exec(streamedResponse)) !== null) {
            lastStatus = match[1];
          }
          if (lastStatus) {
            setStatus(lastStatus);
          }
          displayContent = displayContent.replace(/<<STATUS:.*?>>/g, "");

          // Extract pending note
          const pendingNoteMatch = displayContent.match(
            /<<PENDING_NOTE:(.*?)>>/,
          );
          if (pendingNoteMatch) {
            try {
              const noteData = JSON.parse(pendingNoteMatch[1]);
              setPendingNote(noteData);
            } catch {}
          }
          displayContent = displayContent
            .replace(/<<PENDING_NOTE:.*?>>/g, "")
            .trim();

          if (displayContent) {
            setMessages((prev) => {
              const newHistory = [...prev];
              newHistory[newHistory.length - 1] = {
                role: "assistant",
                content: displayContent,
              };
              return newHistory;
            });
          }
        }

        setStatus(null);

        // Save session after stream completes
        setMessages((prev) => {
          // Auto-title from first user message
          const firstUserMsg = prev.find((m) => m.role === "user");
          const autoTitle = firstUserMsg
            ? firstUserMsg.content.slice(0, 50) +
              (firstUserMsg.content.length > 50 ? "..." : "")
            : undefined;

          // Check if this is a new session that needs titling
          const session = sessions.find((s) => s.id === sessionId);
          const needsTitle = session?.title === "New conversation" && autoTitle;

          saveSession(sessionId!, prev, needsTitle ? autoTitle : undefined);

          if (needsTitle) {
            setSessions((prevSessions) =>
              prevSessions.map((s) =>
                s.id === sessionId ? { ...s, title: autoTitle! } : s,
              ),
            );
          }

          return prev;
        });
      } catch (error) {
        console.error("Agent chat error:", error);
        const errorMessage =
          error instanceof Error ? error.message : "Unknown error";
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: `Error: ${errorMessage}. Please try again.`,
          },
        ]);
      } finally {
        setIsLoading(false);
        setStatus(null);
      }
    },
    [
      input,
      isLoading,
      activeSessionId,
      messages,
      pdfText,
      projectContext,
      projectId,
      createNewSession,
      saveSession,
      sessions,
      showToast,
    ],
  );

  // Summarize & start fresh
  const handleSummarize = useCallback(async () => {
    if (isSummarizing || messages.length <= 1) return;
    setIsSummarizing(true);

    try {
      const res = await fetch("/api/chat/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages, projectContext }),
      });

      if (!res.ok) throw new Error("Failed to summarize");
      const { summary } = await res.json();

      // Create new session with summary
      const newId = await createNewSession(summary);
      if (newId) {
        setSessionSummary(summary);
        showToast({
          message: "Context summarized, fresh conversation started",
          type: "success",
        });
      }
    } catch {
      showToast({ message: "Failed to summarize context", type: "error" });
    } finally {
      setIsSummarizing(false);
    }
  }, [isSummarizing, messages, projectContext, createNewSession, showToast]);

  // Note confirmation
  const handleConfirmSaveNote = useCallback(async () => {
    if (!pendingNote || !projectId) return;
    setSavingNote(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: pendingNote.title,
          content: pendingNote.content,
        }),
      });
      if (res.ok) {
        showToast({ message: "Note saved to project", type: "success" });
        onNoteSaved?.();
      } else {
        const data = await res.json().catch(() => ({}));
        showToast({
          message: data.error || "Failed to save note",
          type: "error",
        });
      }
    } catch {
      showToast({ message: "Failed to save note", type: "error" });
    } finally {
      setSavingNote(false);
      setPendingNote(null);
    }
  }, [pendingNote, projectId, showToast, onNoteSaved]);

  // Ultra gate
  if (!isUltra) {
    return (
      <div className="flex flex-col items-center justify-center h-full bg-background text-foreground p-6">
        <Lock className="h-10 w-10 text-muted-foreground/70 mb-3" />
        <h3 className="text-sm font-semibold mb-1">Agent is an Ultra feature</h3>
        <p className="text-xs text-muted-foreground text-center max-w-[200px]">
          Upgrade to Ultra to access the AI research assistant for your projects.
        </p>
      </div>
    );
  }

  const activeSession = sessions.find((s) => s.id === activeSessionId);

  return (
    <div className="flex flex-col h-full bg-background text-foreground rounded-lg overflow-hidden">
      {/* Header bar */}
      <div className="flex items-center gap-1 px-3 py-2 border-b border-border min-h-[40px]">
        {!sessionsLoaded ? (
          <div className="h-6 w-36 rounded bg-muted animate-pulse" />
        ) : (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex items-center gap-1 px-2 py-1 rounded text-xs text-foreground/80 hover:bg-muted transition-colors truncate max-w-[180px]">
              <ChevronDown className="h-3 w-3 flex-shrink-0" />
              <span className="truncate">
                {activeSession?.title || "New conversation"}
              </span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="start"
            className="w-64 bg-muted/50 border-border"
          >
            {sessions.map((s) => (
              <DropdownMenuItem
                key={s.id}
                onClick={() => loadSession(s.id)}
                className={`flex flex-col items-start gap-0.5 cursor-pointer ${
                  s.id === activeSessionId
                    ? "bg-muted"
                    : "hover:bg-muted"
                }`}
              >
                <span className="text-xs truncate w-full text-foreground">
                  {s.title}
                </span>
                <span className="text-[10px] text-muted-foreground/70">
                  {formatRelativeTime(s.updatedAt)} · {s.messageCount} messages
                </span>
              </DropdownMenuItem>
            ))}
            {sessions.length > 0 && <DropdownMenuSeparator className="bg-border" />}
            <DropdownMenuItem
              onClick={() => createNewSession()}
              className="cursor-pointer hover:bg-muted"
            >
              <Plus className="h-3 w-3 mr-1.5 text-emerald-400" />
              <span className="text-xs text-foreground">New conversation</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        )}

        <div className="flex-1" />

        <button
          onClick={() => createNewSession()}
          className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
          title="New conversation"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>

        {activeSessionId && (
          <button
            onClick={() => deleteSession(activeSessionId)}
            className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-red-400 transition-colors"
            title="Delete conversation"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Context usage bar */}
      <ContextUsageBar
        percent={contextPercent}
        onSummarize={handleSummarize}
        isSummarizing={isSummarizing}
      />

      {/* Messages area */}
      <div ref={messagesContainerRef} className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
        {!sessionsLoaded ? (
          <>
            {/* Shimmer message bubbles */}
            <div className="flex flex-col gap-0.5 items-start">
              <div className="rounded-lg px-3 py-2 max-w-[80%] space-y-2">
                <div className="h-3 w-48 rounded bg-muted animate-pulse" />
                <div className="h-3 w-64 rounded bg-muted animate-pulse" />
                <div className="h-3 w-36 rounded bg-muted animate-pulse" />
              </div>
            </div>
          </>
        ) : (
        <>
        {/* Summary card */}
        {sessionSummary && (
          <div className="rounded-lg border border-border bg-muted/50 p-3 mb-2">
            <div className="flex items-center gap-1.5 mb-1.5">
              <RotateCw className="h-3 w-3 text-emerald-400" />
              <span className="text-[10px] font-medium text-emerald-400 uppercase tracking-wide">
                Previous Context
              </span>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {sessionSummary}
            </p>
          </div>
        )}

        {messages.map((msg, i) => (
          <div
            key={i}
            className={`flex flex-col gap-0.5 ${
              msg.role === "user" ? "items-end" : "items-start"
            }`}
          >
            <div
              className={`rounded-lg px-3 py-2 text-xs max-w-[90%] overflow-hidden ${
                msg.role === "user"
                  ? "bg-muted text-foreground whitespace-pre-wrap"
                  : "text-foreground"
              }`}
            >
              {msg.role === "user" ? (
                msg.content
              ) : (
                <div className="prose prose-xs prose-neutral dark:prose-invert max-w-none break-words [&_p]:my-1 [&_ul]:my-1 [&_ol]:my-1 [&_li]:my-0.5 [&_h1]:text-sm [&_h2]:text-xs [&_h3]:text-xs [&_a]:text-emerald-400 [&_strong]:text-foreground [&_code]:text-emerald-300 [&_code]:bg-muted [&_pre]:bg-muted/50 [&_pre]:border [&_pre]:border-border">
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm, remarkMath]}
                    rehypePlugins={[rehypeKatex]}
                    components={{
                      a: ({ href, children, ...props }: any) => {
                        const pageMatch = href?.match(/^#page-(\d+)$/);
                        if (pageMatch) {
                          const pageNum = parseInt(pageMatch[1], 10);
                          return (
                            <button
                              onClick={(e) => {
                                e.preventDefault();
                                const paragraph = (e.currentTarget as HTMLElement).closest('p, li, div.prose');
                                const contextText = paragraph?.textContent || '';
                                window.dispatchEvent(
                                  new CustomEvent('navigate-to-page', {
                                    detail: { pageNumber: pageNum, contextText, paperId: currentWorkId },
                                  })
                                );
                              }}
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-muted hover:bg-muted/80 text-emerald-400 text-[10px] font-medium transition-colors cursor-pointer border-none"
                              title={`Go to page ${pageNum}`}
                            >
                              <FileText className="h-2.5 w-2.5" />
                              {children}
                            </button>
                          );
                        }
                        return <a href={href} target="_blank" rel="noopener noreferrer" {...props}>{children}</a>;
                      },
                    }}
                  >
                    {msg.content}
                  </ReactMarkdown>
                </div>
              )}
            </div>
          </div>
        ))}

        {/* Loading indicator */}
        {isLoading &&
          (!messages.length ||
            messages[messages.length - 1].role !== "assistant" ||
            !messages[messages.length - 1].content) && (
            <div className="flex items-start gap-2 text-xs p-2">
              <div className="flex items-center gap-1.5 text-emerald-400">
                <Loader2 className="h-3 w-3 animate-spin" />
                <span className="font-medium">
                  {status || "Thinking..."}
                </span>
              </div>
            </div>
          )}

        <div ref={messagesEndRef} />
        </>
        )}
      </div>

      {/* Pending note card */}
      {pendingNote && (
        <div className="mx-2 mb-2 rounded-lg border border-emerald-500/30 bg-emerald-500/5 overflow-hidden">
          <div className="flex items-center justify-between px-3 pt-3 pb-1">
            <span className="text-xs font-semibold text-emerald-400">
              Save note to project?
            </span>
            <Button
              size="sm"
              variant="ghost"
              className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground"
              onClick={() => setPendingNote(null)}
              disabled={savingNote}
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
          <div className="px-3 pb-2">
            <p className="text-xs font-medium mb-2 text-foreground">
              {pendingNote.title}
            </p>
            <div className="max-h-48 overflow-y-auto rounded border border-border bg-muted/50 p-2">
              <div className="prose prose-sm prose-neutral dark:prose-invert max-w-none text-[11px] leading-relaxed">
                <ReactMarkdown>{pendingNote.content}</ReactMarkdown>
              </div>
            </div>
          </div>
          <div className="flex gap-2 px-3 pb-3">
            <Button
              size="sm"
              className="h-7 text-xs flex-1 bg-emerald-600 hover:bg-emerald-700 text-white"
              onClick={handleConfirmSaveNote}
              disabled={savingNote}
            >
              {savingNote ? (
                <Loader2 className="h-3 w-3 animate-spin mr-1" />
              ) : (
                <Check className="h-3 w-3 mr-1" />
              )}
              Save
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs border-border text-foreground/80 hover:bg-muted"
              onClick={() => setPendingNote(null)}
              disabled={savingNote}
            >
              Dismiss
            </Button>
          </div>
        </div>
      )}

      {/* Input area */}
      <form
        onSubmit={handleSubmit}
        className="p-2 border-t border-border bg-muted/50"
      >
        {!sessionsLoaded ? (
          <div className="flex gap-2">
            <div className="flex-1 h-8 rounded-md bg-muted animate-pulse" />
            <div className="h-8 w-10 rounded-md bg-muted animate-pulse" />
          </div>
        ) : (
          <div className="flex gap-2">
            <input
              ref={inputRef}
              className="flex-1 min-w-0 h-8 rounded-md border border-border bg-muted px-3 py-1 text-xs text-foreground placeholder:text-muted-foreground/70 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500 font-mono"
              placeholder="Ask about your research..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={isLoading}
            />
            <Button
              type="submit"
              size="sm"
              className="h-8 px-3 bg-emerald-600 hover:bg-emerald-700 text-white"
              disabled={isLoading || !input.trim()}
            >
              <Sparkles className="h-4 w-4" />
            </Button>
          </div>
        )}
      </form>
    </div>
  );
}
