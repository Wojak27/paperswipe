"use client";

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogAction,
  AlertDialogCancel,
} from '@/components/ui/alert-dialog';
import {
  Loader2,
  Plus,
  Trash2,
  Lock,
  BookOpen,
  Pencil,
  Bold,
  Italic,
  Strikethrough,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  ListChecks,
  Quote,
  Code,
  Link,
  Minus,
  X,
  ChevronDown,
} from "lucide-react";
import MarkdownRenderer from "@/components/markdown-editor/MarkdownRenderer";
import StyledMarkdownEditor from "@/components/markdown-editor/StyledMarkdownEditor";
import { usePaperAutocomplete, type PaperSuggestion } from "@/hooks/usePaperAutocomplete";
import { cn } from "@/lib/utils";

const NOTE_ADJECTIVES = [
  "fabulous", "brilliant", "legendary", "magnificent", "glorious",
  "spectacular", "marvelous", "extraordinary", "phenomenal", "splendid",
  "majestic", "supreme", "epic", "grand", "mighty", "noble", "superb",
  "exquisite", "dazzling", "stellar", "radical", "ultimate", "prime",
];

const NOTE_NOUNS = [
  "note", "scribble", "thought", "memo", "jotting", "brain-dump",
  "musings", "findings", "discovery", "insight", "revelation",
  "masterpiece", "opus", "draft", "sketch", "rambling",
];

function randomNoteName(): string {
  const adj = NOTE_ADJECTIVES[Math.floor(Math.random() * NOTE_ADJECTIVES.length)];
  const noun = NOTE_NOUNS[Math.floor(Math.random() * NOTE_NOUNS.length)];
  return `my-${adj}-${noun}`;
}

const EXAMPLE_NOTE_TITLE = "Getting Started";
const EXAMPLE_NOTE_CONTENT = `# Project Notes

Welcome to your project notes! Use the toolbar or **keyboard shortcuts** to format.

## Text Formatting
- **Bold** text — Cmd/Ctrl+B
- *Italic* text — Cmd/Ctrl+I
- ~~Strikethrough~~ text
- \`Inline code\` — Cmd/Ctrl+Shift+K
- [Links](https://example.com) — Cmd/Ctrl+K

## Lists

Bullet list (type \`- \` or use toolbar):
- First item
- Second item
  - Nested item

Numbered list (type \`1. \`):
1. Step one
2. Step two
3. Step three

Task list (type \`- [ ] \`):
- [ ] Read the paper
- [ ] Write summary
- [x] Add to project

## Other

> Blockquotes for citing passages

\`\`\`
Code blocks for methods or equations
\`\`\`

---

Delete this note and start writing your own!`;

interface ProjectNote {
  id: string;
  title: string;
  content: string;
  created_at: string;
  updated_at: string;
}

interface PinnedPaper {
  id: string;
  title: string;
}

interface ProjectNotesProps {
  projectId: string;
  userTier: "free" | "pro" | "lifetime" | "ultra";
  initialNoteId?: string | null;
  onNoteSelect?: (noteId: string | null) => void;
  pinnedPapers?: PinnedPaper[];
  selectedPaperId?: string | null;
  onSelectPaper?: (paperId: string) => void;
  onUnpinPaper?: (paperId: string) => void;
  onPinPaper?: (paperId: string) => void;
  allPapers?: PinnedPaper[];
  refreshTrigger?: number;
}

function PaperAutocompleteDropdown({
  suggestions,
  selectedIndex,
  position,
  query,
  onSelect,
  onClose,
}: {
  suggestions: PaperSuggestion[];
  selectedIndex: number;
  position: { top: number; left: number };
  query: string;
  onSelect: (s: PaperSuggestion) => void;
  onClose: () => void;
}) {
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        onClose();
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [onClose]);

  // Scroll selected item into view
  useEffect(() => {
    const el = dropdownRef.current?.children[selectedIndex] as HTMLElement;
    el?.scrollIntoView({ block: "nearest" });
  }, [selectedIndex]);

  return (
    <div
      ref={dropdownRef}
      className="absolute z-50 w-80 max-h-64 overflow-y-auto bg-popover border border-border rounded-md shadow-lg"
      style={{
        top: position.top,
        left: Math.max(0, Math.min(position.left, 200)),
      }}
    >
      {suggestions.length === 0 ? (
        <div className="px-3 py-2 text-sm text-muted-foreground">
          {query.length < 1 ? "Type to search papers..." : "No papers found"}
        </div>
      ) : (
        suggestions.map((s, i) => (
          <button
            key={s.id}
            className={cn(
              "w-full text-left px-3 py-2 text-sm transition-colors",
              i === selectedIndex
                ? "bg-accent text-accent-foreground"
                : "hover:bg-muted",
            )}
            onMouseDown={(e) => {
              e.preventDefault();
              onSelect(s);
            }}
          >
            <span className="line-clamp-2">{s.title}</span>
          </button>
        ))
      )}
    </div>
  );
}

export default function ProjectNotes({
  projectId,
  userTier,
  initialNoteId,
  onNoteSelect,
  pinnedPapers,
  selectedPaperId,
  onSelectPaper,
  onUnpinPaper,
  onPinPaper,
  allPapers,
  refreshTrigger,
}: ProjectNotesProps) {
  const [notes, setNotes] = useState<ProjectNote[]>([]);
  const [selectedNote, setSelectedNote] = useState<ProjectNote | null>(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editContent, setEditContent] = useState("");
  const [showPreview, setShowPreview] = useState(false);
  const [isExampleNote, setIsExampleNote] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const { showToast } = useToast();
  const autoSaveTimerRef = useRef<NodeJS.Timeout | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Stable paper list for autocomplete
  const paperSuggestions = useMemo<PaperSuggestion[]>(
    () => (allPapers || []).map((p) => ({ id: p.id, title: p.title })),
    [allPapers],
  );

  const autocomplete = usePaperAutocomplete(
    textareaRef,
    paperSuggestions,
    editContent,
    setEditContent,
  );

  // Detect indent mode based on cursor position (used by keyboard handler)
  const detectIndentMode = useCallback((_el: HTMLTextAreaElement) => {
    // Styling is now handled by StyledMarkdownEditor
  }, []);

  // Obsidian-style key bindings for the markdown editor
  const handleEditorKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      // Let autocomplete handle keyboard events first
      if (autocomplete.handleKeyDown(e)) return;

      const ta = e.currentTarget;
      const { selectionStart, selectionEnd, value } = ta;
      const mod = e.metaKey || e.ctrlKey;

      const wrapSelection = (before: string, after: string) => {
        e.preventDefault();
        const selected = value.slice(selectionStart, selectionEnd);
        const newValue =
          value.slice(0, selectionStart) +
          before +
          selected +
          after +
          value.slice(selectionEnd);
        setEditContent(newValue);
        // Restore cursor position after React re-render
        requestAnimationFrame(() => {
          ta.selectionStart = selectionStart + before.length;
          ta.selectionEnd = selectionEnd + before.length;
        });
      };

      const insertAtLineStart = (prefix: string) => {
        e.preventDefault();
        const lineStart = value.lastIndexOf("\n", selectionStart - 1) + 1;
        const newValue =
          value.slice(0, lineStart) + prefix + value.slice(lineStart);
        setEditContent(newValue);
        requestAnimationFrame(() => {
          ta.selectionStart = selectionStart + prefix.length;
          ta.selectionEnd = selectionEnd + prefix.length;
        });
      };

      // Cmd/Ctrl+B → Bold
      if (mod && e.key === "b") {
        wrapSelection("**", "**");
        return;
      }
      // Cmd/Ctrl+I → Italic
      if (mod && e.key === "i") {
        wrapSelection("*", "*");
        return;
      }
      // Cmd/Ctrl+K → Link
      if (mod && e.key === "k") {
        e.preventDefault();
        const selected = value.slice(selectionStart, selectionEnd);
        const linkText = selected || "link text";
        const newValue =
          value.slice(0, selectionStart) +
          `[${linkText}](url)` +
          value.slice(selectionEnd);
        setEditContent(newValue);
        requestAnimationFrame(() => {
          // Select "url" for easy replacement
          const urlStart = selectionStart + linkText.length + 3;
          ta.selectionStart = urlStart;
          ta.selectionEnd = urlStart + 3;
        });
        return;
      }
      // Cmd/Ctrl+Shift+K → Code block
      if (mod && e.shiftKey && e.key === "k") {
        wrapSelection("`", "`");
        return;
      }
      // Cmd/Ctrl+Shift+H → Highlight (==text==)
      if (mod && e.shiftKey && e.key === "h") {
        wrapSelection("==", "==");
        return;
      }
      // Tab → Indent
      if (e.key === "Tab" && !e.shiftKey && !mod) {
        e.preventDefault();
        const newValue =
          value.slice(0, selectionStart) + "\t" + value.slice(selectionEnd);
        setEditContent(newValue);
        requestAnimationFrame(() => {
          ta.selectionStart = selectionStart + 1;
          ta.selectionEnd = selectionStart + 1;
        });
        return;
      }
      // Shift+Tab → Outdent
      if (e.key === "Tab" && e.shiftKey && !mod) {
        e.preventDefault();
        const lineStart = value.lastIndexOf("\n", selectionStart - 1) + 1;
        if (value[lineStart] === "\t") {
          const newValue =
            value.slice(0, lineStart) + value.slice(lineStart + 1);
          setEditContent(newValue);
          requestAnimationFrame(() => {
            ta.selectionStart = Math.max(selectionStart - 1, lineStart);
            ta.selectionEnd = Math.max(selectionEnd - 1, lineStart);
          });
        }
        return;
      }
      // Cmd/Ctrl+Shift+1..6 → Headings
      if (mod && e.shiftKey && e.key >= "1" && e.key <= "6") {
        const level = parseInt(e.key);
        const prefix = "#".repeat(level) + " ";
        // Remove existing heading prefix first
        const lineStart = value.lastIndexOf("\n", selectionStart - 1) + 1;
        const existingMatch = value.slice(lineStart).match(/^#{1,6}\s/);
        if (existingMatch) {
          const newValue =
            value.slice(0, lineStart) +
            prefix +
            value.slice(lineStart + existingMatch[0].length);
          setEditContent(newValue);
          const diff = prefix.length - existingMatch[0].length;
          requestAnimationFrame(() => {
            ta.selectionStart = selectionStart + diff;
            ta.selectionEnd = selectionEnd + diff;
          });
        } else {
          insertAtLineStart(prefix);
        }
        return;
      }
      // Enter → continue list/quote prefix on new line
      if (e.key === "Enter" && !mod && !e.shiftKey) {
        const lineStart = value.lastIndexOf("\n", selectionStart - 1) + 1;
        const currentLine = value.slice(lineStart, selectionStart);

        // Match bullet list: "- ", "* ", "  - ", etc.
        const bulletMatch = currentLine.match(/^(\s*)([-*])\s/);
        // Match numbered list: "1. ", "12. ", etc.
        const numberedMatch = currentLine.match(/^(\s*)(\d+)\.\s/);
        // Match task list: "- [ ] ", "- [x] ", etc.
        const taskMatch = currentLine.match(/^(\s*)- \[[ x]\]\s/);
        // Match blockquote: "> ", "> > ", etc.
        const quoteMatch = currentLine.match(/^((?:>\s*)+)/);

        let continuation: string | null = null;

        if (taskMatch) {
          // If the line is just the prefix with no content, clear it
          const content = currentLine.slice(taskMatch[0].length);
          if (!content.trim()) {
            // Remove the empty prefix line
            e.preventDefault();
            const newValue =
              value.slice(0, lineStart) + "\n" + value.slice(selectionStart);
            setEditContent(newValue);
            requestAnimationFrame(() => {
              ta.selectionStart = lineStart + 1;
              ta.selectionEnd = lineStart + 1;
            });
            return;
          }
          continuation = taskMatch[1] + "- [ ] ";
        } else if (bulletMatch) {
          const content = currentLine.slice(bulletMatch[0].length);
          if (!content.trim()) {
            e.preventDefault();
            const newValue =
              value.slice(0, lineStart) + "\n" + value.slice(selectionStart);
            setEditContent(newValue);
            requestAnimationFrame(() => {
              ta.selectionStart = lineStart + 1;
              ta.selectionEnd = lineStart + 1;
            });
            return;
          }
          continuation = bulletMatch[1] + bulletMatch[2] + " ";
        } else if (numberedMatch) {
          const content = currentLine.slice(numberedMatch[0].length);
          if (!content.trim()) {
            e.preventDefault();
            const newValue =
              value.slice(0, lineStart) + "\n" + value.slice(selectionStart);
            setEditContent(newValue);
            requestAnimationFrame(() => {
              ta.selectionStart = lineStart + 1;
              ta.selectionEnd = lineStart + 1;
            });
            return;
          }
          const nextNum = parseInt(numberedMatch[2]) + 1;
          continuation = numberedMatch[1] + nextNum + ". ";
        } else if (quoteMatch) {
          const content = currentLine.slice(quoteMatch[0].length);
          if (!content.trim()) {
            e.preventDefault();
            const newValue =
              value.slice(0, lineStart) + "\n" + value.slice(selectionStart);
            setEditContent(newValue);
            requestAnimationFrame(() => {
              ta.selectionStart = lineStart + 1;
              ta.selectionEnd = lineStart + 1;
            });
            return;
          }
          continuation = quoteMatch[1];
        }

        if (continuation) {
          e.preventDefault();
          const newValue =
            value.slice(0, selectionStart) +
            "\n" +
            continuation +
            value.slice(selectionEnd);
          setEditContent(newValue);
          requestAnimationFrame(() => {
            const newPos = selectionStart + 1 + continuation!.length;
            ta.selectionStart = newPos;
            ta.selectionEnd = newPos;
          });
          return;
        }
      }
    },
    [autocomplete.handleKeyDown],
  );

  // Toolbar action helper — applies formatting via the textarea ref
  const toolbarAction = useCallback(
    (
      action:
        | "bold"
        | "italic"
        | "strikethrough"
        | "h1"
        | "h2"
        | "h3"
        | "bullet"
        | "numbered"
        | "checklist"
        | "quote"
        | "code"
        | "link"
        | "hr",
    ) => {
      const ta = textareaRef.current;
      if (!ta) return;
      ta.focus();

      const { selectionStart, selectionEnd, value } = ta;
      const selected = value.slice(selectionStart, selectionEnd);
      const lineStart = value.lastIndexOf("\n", selectionStart - 1) + 1;

      const wrap = (before: string, after: string) => {
        const newValue =
          value.slice(0, selectionStart) +
          before +
          selected +
          after +
          value.slice(selectionEnd);
        setEditContent(newValue);
        requestAnimationFrame(() => {
          ta.selectionStart = selectionStart + before.length;
          ta.selectionEnd = selectionEnd + before.length;
        });
      };

      const prefixLine = (prefix: string) => {
        const newValue =
          value.slice(0, lineStart) + prefix + value.slice(lineStart);
        setEditContent(newValue);
        requestAnimationFrame(() => {
          ta.selectionStart = selectionStart + prefix.length;
          ta.selectionEnd = selectionEnd + prefix.length;
        });
      };

      const insertText = (text: string) => {
        const newValue =
          value.slice(0, selectionStart) + text + value.slice(selectionEnd);
        setEditContent(newValue);
        requestAnimationFrame(() => {
          ta.selectionStart = selectionStart + text.length;
          ta.selectionEnd = selectionStart + text.length;
        });
      };

      switch (action) {
        case "bold":
          wrap("**", "**");
          break;
        case "italic":
          wrap("*", "*");
          break;
        case "strikethrough":
          wrap("~~", "~~");
          break;
        case "h1":
          prefixLine("# ");
          break;
        case "h2":
          prefixLine("## ");
          break;
        case "h3":
          prefixLine("### ");
          break;
        case "bullet":
          prefixLine("- ");
          break;
        case "numbered":
          prefixLine("1. ");
          break;
        case "checklist":
          prefixLine("- [ ] ");
          break;
        case "quote":
          prefixLine("> ");
          break;
        case "code":
          wrap("`", "`");
          break;
        case "link": {
          const linkText = selected || "link text";
          const newValue =
            value.slice(0, selectionStart) +
            `[${linkText}](url)` +
            value.slice(selectionEnd);
          setEditContent(newValue);
          requestAnimationFrame(() => {
            const urlStart = selectionStart + linkText.length + 3;
            ta.selectionStart = urlStart;
            ta.selectionEnd = urlStart + 3;
          });
          break;
        }
        case "hr":
          insertText("\n---\n");
          break;
      }
    },
    [],
  );

  // Fetch notes on mount
  useEffect(() => {
    fetchNotes();
  }, [projectId]);

  // Re-fetch notes when refreshTrigger changes (e.g. chatbot saved a note)
  useEffect(() => {
    if (refreshTrigger && refreshTrigger > 0) {
      fetchNotes();
    }
  }, [refreshTrigger]);

  // Update local state when selected note changes, and notify parent
  useEffect(() => {
    if (selectedNote) {
      setEditTitle(selectedNote.title);
      setEditContent(selectedNote.content);
      onNoteSelect?.(selectedNote.id);
    } else {
      onNoteSelect?.(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedNote]);

  // Auto-save with debounce when title or content changes
  useEffect(() => {
    if (!selectedNote || isExampleNote) return;

    // Skip if nothing changed
    if (
      editTitle === selectedNote.title &&
      editContent === selectedNote.content
    )
      return;

    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
    }

    autoSaveTimerRef.current = setTimeout(async () => {
      try {
        setSaving(true);
        const response = await fetch(
          `/api/projects/${projectId}/notes/${selectedNote.id}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              title: editTitle || "Untitled Note",
              content: editContent,
            }),
          },
        );

        if (!response.ok) throw new Error("Failed to save");

        const data = await response.json();
        const updatedNote = data.note;

        setNotes((prev) =>
          prev.map((n) => (n.id === updatedNote.id ? updatedNote : n)),
        );
        // Update selectedNote ref without triggering the editTitle/editContent reset
        selectedNote.title = updatedNote.title;
        selectedNote.content = updatedNote.content;
        selectedNote.updated_at = updatedNote.updated_at;
      } catch (error) {
        console.error("[ProjectNotes] Auto-save error:", error);
      } finally {
        setSaving(false);
      }
    }, 1500);

    return () => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editTitle, editContent]);

  const fetchNotes = async () => {
    try {
      setLoading(true);
      const response = await fetch(`/api/projects/${projectId}/notes`);

      if (!response.ok) {
        throw new Error("Failed to fetch notes");
      }

      const data = await response.json();
      setNotes(data.notes || []);

      // Select note from URL param, or first note, or show example
      if (data.notes?.length > 0 && !selectedNote) {
        const targetNote = initialNoteId
          ? data.notes.find((n: ProjectNote) => n.id === initialNoteId)
          : null;
        setSelectedNote(targetNote || data.notes[0]);
      } else if (!data.notes?.length) {
        // Show example note for empty projects (not persisted)
        setEditTitle(EXAMPLE_NOTE_TITLE);
        setEditContent(EXAMPLE_NOTE_CONTENT);
        setIsExampleNote(true);
        setShowPreview(true);
      }
    } catch (error) {
      console.error("[ProjectNotes] Error fetching notes:", error);
      showToast({
        message: "Failed to load notes",
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  const saveExampleNote = async () => {
    try {
      setCreating(true);
      const response = await fetch(`/api/projects/${projectId}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editTitle || EXAMPLE_NOTE_TITLE,
          content: editContent,
        }),
      });

      if (response.status === 402) {
        showToast({
          message:
            "You've reached your note limit. Upgrade to Pro to create unlimited notes.",
          type: "error",
        });
        return;
      }

      if (!response.ok) {
        throw new Error("Failed to create note");
      }

      const data = await response.json();
      const newNote = data.note;

      setNotes((prev) => [...prev, newNote]);
      setSelectedNote(newNote);
      setIsExampleNote(false);

      showToast({
        message: "Note saved",
        type: "success",
      });
    } catch (error) {
      console.error("[ProjectNotes] Error saving example note:", error);
      showToast({
        message: "Failed to save note",
        type: "error",
      });
    } finally {
      setCreating(false);
    }
  };

  const createNote = async () => {
    // If currently viewing example note, save it first
    if (isExampleNote) {
      await saveExampleNote();
      return;
    }

    try {
      setCreating(true);
      const response = await fetch(`/api/projects/${projectId}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: randomNoteName(),
          content: "",
        }),
      });

      if (response.status === 402) {
        // Payment required - user at free tier limit
        showToast({
          message:
            "You've reached your note limit. Upgrade to Pro to create unlimited notes.",
          type: "error",
        });
        return;
      }

      if (!response.ok) {
        throw new Error("Failed to create note");
      }

      const data = await response.json();
      const newNote = data.note;

      setNotes((prev) => [...prev, newNote]);
      setSelectedNote(newNote);

      showToast({
        message: "Note created",
        type: "success",
      });
    } catch (error) {
      console.error("[ProjectNotes] Error creating note:", error);
      showToast({
        message: "Failed to create note",
        type: "error",
      });
    } finally {
      setCreating(false);
    }
  };

  const confirmDeleteNote = async (noteId: string) => {
    try {
      setDeleting(noteId);
      const response = await fetch(
        `/api/projects/${projectId}/notes/${noteId}`,
        {
          method: "DELETE",
        },
      );

      if (!response.ok) {
        throw new Error("Failed to delete note");
      }

      setNotes((prev) => prev.filter((n) => n.id !== noteId));

      if (selectedNote?.id === noteId) {
        // Select first remaining note or null
        const remaining = notes.filter((n) => n.id !== noteId);
        setSelectedNote(remaining.length > 0 ? remaining[0] : null);
      }

      showToast({
        message: "Note deleted",
        type: "success",
      });
    } catch (error) {
      console.error("[ProjectNotes] Error deleting note:", error);
      showToast({
        message: "Failed to delete note",
        type: "error",
      });
    } finally {
      setDeleting(null);
    }
  };

  // Check if at free tier limit
  const canCreateNote = userTier !== "free" || notes.length < 1;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="h-full flex">
      {/* Notes list sidebar - collapsed, slides out on hover */}
      <div
        className="group/sidebar border-r flex-shrink-0 w-10 hover:w-48 overflow-hidden transition-[width] duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] bg-background"
      >
        <div className="w-48 h-full flex flex-col">
          <div className="px-1.5 py-3 border-b flex items-center gap-2">
            <Button
              size="sm"
              variant="ghost"
              className="h-7 w-7 p-0 flex-shrink-0"
              onClick={createNote}
              disabled={!canCreateNote || creating}
            >
              {creating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
            </Button>
            <h3 className="font-semibold text-sm whitespace-nowrap">Notes</h3>
          </div>

          {/* Notes list - hidden when collapsed */}
          <div className="flex-1 overflow-y-auto opacity-0 group-hover/sidebar:opacity-100 transition-opacity duration-300">
            {notes.length === 0 ? (
              <div className="p-3 text-center text-xs text-muted-foreground whitespace-nowrap">
                {userTier === "free" ? "Create your first note" : "No notes yet"}
              </div>
            ) : (
              <div className="space-y-1 p-2">
                {notes.map((note) => (
                  <div
                    key={note.id}
                    className={`group w-full flex items-center gap-1 px-2 py-2 rounded text-sm transition-colors ${
                      selectedNote?.id === note.id
                        ? "bg-primary text-primary-foreground"
                        : "hover:bg-secondary text-foreground"
                    }`}
                  >
                    <button
                      onClick={() => setSelectedNote(note)}
                      className="flex-1 text-left truncate flex items-center gap-1.5"
                      title={note.title}
                    >
                      <span className="truncate">{note.title || "Untitled Note"}</span>
                      {!note.content?.trim() && (
                        <span className={`text-[10px] italic flex-shrink-0 ${
                          selectedNote?.id === note.id
                            ? "text-primary-foreground/60"
                            : "text-muted-foreground/60"
                        }`}>empty</span>
                      )}
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (note.content?.trim()) {
                          setPendingDeleteId(note.id);
                        } else {
                          confirmDeleteNote(note.id);
                        }
                      }}
                      className={`flex-shrink-0 p-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity ${
                        selectedNote?.id === note.id
                          ? "hover:bg-primary-foreground/20 text-primary-foreground"
                          : "hover:bg-destructive/10 text-destructive"
                      }`}
                      title="Delete note"
                    >
                      {deleting === note.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Free tier indicator */}
          {userTier === "free" && notes.length >= 1 && (
            <div className="p-3 border-t bg-muted/50 text-xs opacity-0 group-hover/sidebar:opacity-100 transition-opacity duration-300">
              <div className="flex items-center gap-2 text-muted-foreground mb-2">
                <Lock className="h-3 w-3" />
                <span className="whitespace-nowrap">1 note max</span>
              </div>
              <p className="text-xs text-muted-foreground whitespace-nowrap">
                Upgrade to Pro for unlimited notes
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Editor area */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {selectedNote || isExampleNote ? (
          <>
            {/* Editor header */}
            <div className="border-b p-3 flex items-center justify-between">
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder="Note title"
                className="flex-1 text-lg font-semibold bg-transparent border-none outline-none"
              />
              <div className="flex items-center gap-2">
                {isExampleNote && (
                  <span className="text-xs text-muted-foreground italic mr-1">
                    Example note
                  </span>
                )}
                {saving && (
                  <span className="text-xs text-muted-foreground flex items-center gap-1">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Saving
                  </span>
                )}
                <Button
                  size="sm"
                  variant={showPreview ? "secondary" : "outline"}
                  onClick={() => setShowPreview(!showPreview)}
                  className="h-9 text-sm gap-1.5 px-3"
                >
                  {showPreview ? (
                    <>
                      <Pencil className="h-4 w-4" /> Edit
                    </>
                  ) : (
                    <>
                      <BookOpen className="h-4 w-4" /> Preview
                    </>
                  )}
                </Button>
              </div>
            </div>

            {/* Formatting toolbar */}
            {!showPreview && (
              <div className="border-b px-3 py-1.5 flex items-center gap-0.5 flex-wrap bg-muted/20">
                {(
                  [
                    { action: "bold", icon: Bold, title: "Bold (Cmd+B)" },
                    { action: "italic", icon: Italic, title: "Italic (Cmd+I)" },
                    {
                      action: "strikethrough",
                      icon: Strikethrough,
                      title: "Strikethrough",
                    },
                    {
                      action: "code",
                      icon: Code,
                      title: "Inline code (Cmd+Shift+K)",
                    },
                    { action: "link", icon: Link, title: "Link (Cmd+K)" },
                  ] as const
                ).map(({ action, icon: Icon, title }) => (
                  <button
                    key={action}
                    onClick={() => toolbarAction(action)}
                    title={title}
                    className="p-1.5 rounded hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </button>
                ))}

                <div className="w-px h-4 bg-border mx-1" />

                {(
                  [
                    {
                      action: "h1",
                      icon: Heading1,
                      title: "Heading 1 (Cmd+Shift+1)",
                    },
                    {
                      action: "h2",
                      icon: Heading2,
                      title: "Heading 2 (Cmd+Shift+2)",
                    },
                    {
                      action: "h3",
                      icon: Heading3,
                      title: "Heading 3 (Cmd+Shift+3)",
                    },
                  ] as const
                ).map(({ action, icon: Icon, title }) => (
                  <button
                    key={action}
                    onClick={() => toolbarAction(action)}
                    title={title}
                    className="p-1.5 rounded hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </button>
                ))}

                <div className="w-px h-4 bg-border mx-1" />

                {(
                  [
                    { action: "bullet", icon: List, title: "Bullet list" },
                    {
                      action: "numbered",
                      icon: ListOrdered,
                      title: "Numbered list",
                    },
                    {
                      action: "checklist",
                      icon: ListChecks,
                      title: "Task list",
                    },
                  ] as const
                ).map(({ action, icon: Icon, title }) => (
                  <button
                    key={action}
                    onClick={() => toolbarAction(action)}
                    title={title}
                    className="p-1.5 rounded hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </button>
                ))}

                <div className="w-px h-4 bg-border mx-1" />

                {(
                  [
                    { action: "quote", icon: Quote, title: "Blockquote" },
                    { action: "hr", icon: Minus, title: "Horizontal rule" },
                  ] as const
                ).map(({ action, icon: Icon, title }) => (
                  <button
                    key={action}
                    onClick={() => toolbarAction(action)}
                    title={title}
                    className="p-1.5 rounded hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </button>
                ))}
              </div>
            )}

            {/* Editor or preview */}
            <div className="flex-1 overflow-hidden relative">
              {showPreview ? (
                <div className="h-full overflow-y-auto p-4">
                  <MarkdownRenderer
                    content={editContent}
                    onPaperClick={(paperId) => onSelectPaper?.(paperId)}
                  />
                </div>
              ) : (
                <>
                  <StyledMarkdownEditor
                    ref={textareaRef}
                    value={editContent}
                    onChange={(e) => {
                      setEditContent(e.target.value);
                      detectIndentMode(e.target);
                      requestAnimationFrame(() => autocomplete.checkForTrigger());
                    }}
                    onKeyDown={handleEditorKeyDown}
                    onSelect={(e) => detectIndentMode(e.currentTarget)}
                    onClick={(e) => detectIndentMode(e.currentTarget)}
                    placeholder="Write your notes here... Supports full markdown formatting. Type [[ to reference papers."
                  />
                  {autocomplete.isOpen && (
                    <PaperAutocompleteDropdown
                      suggestions={autocomplete.suggestions}
                      selectedIndex={autocomplete.selectedIndex}
                      position={autocomplete.position}
                      query={autocomplete.query}
                      onSelect={autocomplete.select}
                      onClose={autocomplete.close}
                    />
                  )}
                </>
              )}
            </div>

            {/* Footer with stats */}
            <div className="border-t px-4 py-2 bg-muted/30 text-xs text-muted-foreground flex justify-between">
              <span>{editContent.length} characters</span>
              <span>
                {isExampleNote
                  ? "Not saved yet — edit and save to keep"
                  : `Updated ${new Date(selectedNote!.updated_at).toLocaleDateString()}`}
              </span>
            </div>
          </>
        ) : (
          <div className="flex items-center justify-center h-full text-muted-foreground">
            <div className="text-center">
              <p className="mb-3">No notes yet</p>
              <Button
                size="sm"
                onClick={createNote}
                disabled={!canCreateNote || creating}
              >
                {creating ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Creating...
                  </>
                ) : (
                  "Create First Note"
                )}
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Delete confirmation dialog */}
      <AlertDialog
        open={!!pendingDeleteId}
        onOpenChange={(open) => { if (!open) setPendingDeleteId(null); }}
      >
        <AlertDialogContent className="max-w-sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete note?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this note. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setPendingDeleteId(null)}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (pendingDeleteId) {
                  confirmDeleteNote(pendingDeleteId);
                }
                setPendingDeleteId(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
