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
  ArrowUp,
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
import { usePaperAttachments } from "./usePaperAttachments";
import { questionWithPapers, similaritySeed } from "@/lib/paper-attachments";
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

export interface ProjectAgentProps {
  readingDesk?: boolean;
  modelId?: string;
  onBusyChange?: (busy: boolean) => void;
  projectId: string;
  userTier?: "free" | "pro" | "lifetime" | "ultra";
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
    "Hello! I'm your collection research assistant. I can help you synthesize findings across your papers, compare methodologies, identify gaps, and draft literature reviews. What would you like to explore?",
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
  readingDesk = false,
  modelId,
  onBusyChange,
  userTier,
  papers,
  projectName,
  onNoteSaved,
  currentPaperId,
  initialSessionId,
  onSessionChange,
}: ProjectAgentProps) {
  const { showToast } = useToast();
  const canChat = readingDesk || userTier === "ultra";
  const temporary = readingDesk && !projectId;

  // Session state
  const [sessions, setSessions] = useState<AgentSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [sessionsLoaded, setSessionsLoaded] = useState(temporary);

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

  const inputRef = useRef<HTMLTextAreaElement>(null);
  const attachments = usePaperAttachments(readingDesk, isLoading || !sessionsLoaded || isSummarizing);
  const { papers: uploads, reading, clear: clearAttachments } = attachments;
  const emptyDesk = readingDesk && messages.length === 1 && messages[0].role === "assistant";

  useEffect(() => {
    onBusyChange?.(isLoading || savingNote || isSummarizing || reading);
  }, [isLoading, savingNote, isSummarizing, reading, onBusyChange]);

  // Context usage
  const contextPercent = useMemo(
    () => contextUsagePercent(messages),
    [messages],
  );

  // Build project context for the LLM
  const projectContext = useMemo((): ProjectContext => {
    return {
      projectName: projectName || "Untitled Collection",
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
    if (container && !emptyDesk) {
      container.scrollTop = container.scrollHeight;
    }
  }, [messages, status, emptyDesk]);

  // Notify parent when active session changes (for URL sync)
  const onSessionChangeRef = useRef(onSessionChange);
  useEffect(() => { onSessionChangeRef.current = onSessionChange; }, [onSessionChange]);
  useEffect(() => {
    onSessionChangeRef.current?.(activeSessionId);
  }, [activeSessionId]);

  // Load sessions on mount
  useEffect(() => {
    if (!canChat || sessionsLoaded) return;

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
  }, [canChat, projectId]); // eslint-disable-line react-hooks/exhaustive-deps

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

        clearAttachments();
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
    [projectId, clearAttachments],
  );

  // Save session messages
  const saveSession = useCallback(
    async (
      sessionId: string,
      msgs: ChatMessage[],
      title?: string,
    ) => {
      try {
        sessionStorage.setItem(`agent_session_${sessionId}`, JSON.stringify(msgs));
      } catch {
        // Storage limits must not prevent server persistence.
      }

      try {
        const response = await fetch("/api/agent-sessions", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId,
            messages: msgs,
            ...(title ? { title } : {}),
          }),
        });
        if (!response.ok) throw new Error("Save failed");
      } catch {
        showToast({ message: "Couldn’t save this conversation. Copy any answers you need before leaving.", type: "error" });
      }
    },
    [showToast],
  );

  // Create a new session
  const createNewSession = useCallback(
    async (summary?: string, keepAttachments = false) => {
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
        if (!keepAttachments) clearAttachments();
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
    [projectId, clearAttachments],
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
          clearAttachments();
          setActiveSessionId(null);
          setMessages([DEFAULT_WELCOME]);
          setSessionSummary(null);
        }

        showToast({ message: "Conversation deleted", type: "success" });
      } catch {
        showToast({ message: "Failed to delete conversation", type: "error" });
      }
    },
    [activeSessionId, showToast, clearAttachments],
  );

  // Chat submit
  const handleSubmit = useCallback(
    async (e?: React.FormEvent, action?: "similar" | "compare" | "summarize") => {
      e?.preventDefault();
      const similar = action === "similar" || (!input.trim() && uploads.length > 0 && !action);
      const userMessage = similar ? "Find similar papers for the attached PDFs."
        : action === "compare" ? "Compare the attached papers’ approaches, evidence and limitations."
        : action === "summarize" ? "Summarize the main question and findings of each attached paper."
        : input.trim();
      if (!userMessage || isLoading || reading) return;
      const seeds = similar ? uploads.map(p => similaritySeed(p.text)) : undefined;
      if (seeds?.some(seed => !seed.terms.length)) {
        showToast({ message: "Couldn’t identify search terms. Try asking about a topic in the papers.", type: "error" });
        return;
      }

      // Create a session if needed
      let sessionId = activeSessionId;
      setIsLoading(true);
      if (!temporary && !sessionId) {
        sessionId = await createNewSession(undefined, true);
        if (!sessionId) {
          setIsLoading(false);
          showToast({ message: "Failed to create conversation", type: "error" });
          return;
        }
      }

      if (!action) setInput("");
      const updatedMessages: ChatMessage[] = [
        ...messages,
        { role: "user", content: userMessage },
      ];
      setMessages(updatedMessages);
      setStatus(similar ? "Finding related papers…" : null);
      const outgoing = readingDesk && updatedMessages[0]?.role === "assistant" ? updatedMessages.slice(1) : updatedMessages;
      const question = similar ? userMessage : questionWithPapers(userMessage, uploads);

      try {
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: [...outgoing.slice(0, -1), { role: "user", content: question }],
            similar: seeds,
            pdfText: pdfText || undefined,
            projectContext: temporary ? undefined : projectContext,
            projectId: projectId || undefined,
            agentMode: true,
            literatureSearch: readingDesk,
            modelId,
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
        let answer = "";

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
            answer = displayContent;
            setMessages([...updatedMessages, { role: "assistant", content: answer }]);
          }
        }

        setStatus(null);
        if (!answer) {
          answer = "No response was returned. Please try again.";
          setMessages([...updatedMessages, { role: "assistant", content: answer }]);
        }
        if (!sessionId) return;

        // Persist once, outside React's state updater (which can run twice).
        const firstQuestion = updatedMessages.find(m => m.role === "user")?.content ?? userMessage;
        const session = sessions.find(s => s.id === sessionId);
        const title = !session || session.title === "New conversation"
          ? firstQuestion.slice(0, 50) + (firstQuestion.length > 50 ? "…" : "")
          : undefined;
        const history: ChatMessage[] = [...updatedMessages, { role: "assistant", content: answer }];
        await saveSession(sessionId, history, title);
        setSessions(prev => prev.map(s => s.id === sessionId
          ? { ...s, title: title ?? s.title, messages: history, messageCount: history.length }
          : s));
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
      uploads,
      reading,
      readingDesk,
      modelId,
      temporary,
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
        body: JSON.stringify({ messages, projectContext, modelId }),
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
  }, [isSummarizing, messages, projectContext, modelId, createNewSession, showToast]);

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
        showToast({ message: "Note saved to collection", type: "success" });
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
  if (!canChat) {
    return (
      <div className="flex flex-col items-center justify-center h-full bg-background text-foreground p-6">
        <Lock className="h-10 w-10 text-muted-foreground/70 mb-3" />
        <h3 className="text-sm font-semibold mb-1">Agent is an Ultra feature</h3>
        <p className="text-xs text-muted-foreground text-center max-w-[200px]">
          Upgrade to Ultra to access the AI research assistant for your collections.
        </p>
      </div>
    );
  }

  const activeSession = sessions.find((s) => s.id === activeSessionId);

  return (
    <div {...attachments.handlers} className={`relative flex flex-col h-full bg-background text-foreground rounded-lg overflow-hidden ${attachments.dragging ? "ring-2 ring-inset ring-primary" : ""}`}>
      {attachments.dragging && <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center bg-background/95 font-medium text-primary">Drop PDFs here</div>}
      {/* Header bar */}
      {temporary ? (
        <div className="flex items-center justify-between gap-3 border-b px-4 py-2 text-xs text-muted-foreground">
          <span>Temporary chat · Searches OpenAlex. This thread clears when you leave.</span>
          <button type="button" className="shrink-0 underline" disabled={isLoading}
            onClick={() => { clearAttachments(); setMessages([DEFAULT_WELCOME]); setInput(""); inputRef.current?.focus(); }}>
            Clear
          </button>
        </div>
      ) : (
      <div className="flex items-center gap-1 px-3 py-2 border-b border-border min-h-[40px]">
        {!sessionsLoaded ? (
          <div className="h-6 w-36 rounded bg-muted animate-pulse" />
        ) : (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button disabled={isLoading} className="flex items-center gap-1 px-2 py-1 rounded text-xs text-foreground/80 hover:bg-muted transition-colors truncate max-w-[180px]">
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
          disabled={isLoading || !sessionsLoaded}
          title="New conversation"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>

        {activeSessionId && (
          <button
            onClick={() => deleteSession(activeSessionId)}
            className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-red-400 transition-colors"
            disabled={isLoading}
            title="Delete conversation"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      )}

      {/* Context usage bar */}
      {!temporary && <ContextUsageBar
        percent={contextPercent}
        onSummarize={handleSummarize}
        isSummarizing={isSummarizing}
      />}

      {/* Messages area */}
      <div ref={messagesContainerRef} className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3" role="log" aria-label="Conversation">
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

        {emptyDesk && !uploads.length && (
          <div className="space-y-3 px-1 py-2 sm:px-3">
            <p className="font-serif text-2xl">What are you curious about?</p>
            <div className="flex flex-wrap gap-2">
              {(temporary ? [
                ["Find papers", "Find three papers on "],
                ["Compare approaches", "Compare the main research approaches to "],
                ["Plan a literature review", "Help me plan a literature review on "],
              ] : [
                ["Compare methods", "Compare the methods in these papers. Flag missing evidence."],
                ["Find related work", "Search OpenAlex for papers related to this collection."],
                ["Draft a note", "Draft a note on open questions in this collection."],
              ]).map(([label, prompt]) => (
                <button key={label} type="button" className="rounded-md border px-3 py-2 text-left text-sm hover:bg-muted"
                  onClick={() => { setInput(prompt); inputRef.current?.focus(); }}>{label}</button>
              ))}
            </div>
          </div>
        )}
        {emptyDesk && uploads.length > 0 && (
          <p className="px-1 text-sm leading-6 text-muted-foreground">
            Find similar papers by topic or ask about these PDFs. Questions send excerpts from the first 12 pages to your selected model.
          </p>
        )}
        {messages.map((msg, i) => readingDesk && i === 0 && msg.role === "assistant" ? null : (
          <div
            key={i}
            className={`flex flex-col gap-0.5 ${
              msg.role === "user" ? "items-end" : "items-start"
            }`}
          >
            <div
              className={`rounded-lg px-3 py-2 ${readingDesk ? "text-sm" : "text-xs"} max-w-[95%] overflow-x-auto [overflow-wrap:anywhere] ${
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
                        if (pageMatch && !readingDesk) {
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
        <div className="mx-2 mb-2 max-h-[50%] shrink-0 rounded-lg border border-emerald-500/30 bg-emerald-500/5 overflow-y-auto">
          <div className="flex items-center justify-between px-3 pt-3 pb-1">
            <span className="text-xs font-semibold text-emerald-400">
              Save note to collection?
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
        className="shrink-0 p-2 border-t border-border bg-muted/50"
      >
        {attachments.list}
        {!!uploads.length && (
          <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 px-1 text-xs font-medium">
            <button type="button" disabled={reading || isLoading} className="py-1 text-primary hover:underline" onClick={() => handleSubmit(undefined, "similar")}>Find similar</button>
            {uploads.length > 1 && <button type="button" disabled={reading || isLoading} className="py-1 hover:underline" onClick={() => handleSubmit(undefined, "compare")}>Compare</button>}
            <button type="button" disabled={reading || isLoading} className="py-1 hover:underline" onClick={() => handleSubmit(undefined, "summarize")}>Summarize</button>
          </div>
        )}
        {!sessionsLoaded ? (
          <div className="flex gap-2">
            <div className="flex-1 h-8 rounded-md bg-muted animate-pulse" />
            <div className="h-8 w-10 rounded-md bg-muted animate-pulse" />
          </div>
        ) : (
          <div className="flex gap-2">
            {attachments.button}
            <textarea
              ref={inputRef}
              rows={readingDesk ? 2 : 1}
              aria-label="Research question"
              className={`min-w-0 flex-1 resize-none rounded-md border bg-background px-3 focus:outline-none focus:ring-1 focus:ring-primary ${readingDesk ? "py-2 text-base" : "h-8 py-1.5 text-xs"}`}
              placeholder={uploads.length ? "Ask about these PDFs…" : readingDesk ? "Ask a question or drop PDFs here…" : "Ask about your research…"}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={e => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
              disabled={isLoading}
            />
            <Button
              type="submit"
              aria-label="Send research question"
              size="sm"
              className={`self-end bg-[#176b60] text-white hover:bg-[#12564d] ${readingDesk ? "size-11" : "h-8 px-3"}`}
              disabled={isLoading || reading || (!input.trim() && !uploads.length)}
            >
              {isLoading ? <Loader2 className="size-4 animate-spin" /> : <ArrowUp className="size-4" />}
            </Button>
          </div>
        )}
      </form>
    </div>
  );
}
