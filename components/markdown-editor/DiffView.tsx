"use client";

import { useMemo } from "react";
import { Check, X } from "lucide-react";

interface EditSuggestion {
  original: string;
  replacement: string;
  reason: string;
}

interface DiffViewProps {
  content: string;
  edits: EditSuggestion[];
  onAccept: (index: number) => void;
  onReject: (index: number) => void;
}

type Segment =
  | { type: "text"; text: string }
  | { type: "diff"; editIndex: number; original: string; replacement: string; reason: string };

/**
 * Split article content into alternating text/diff segments.
 * Edits are matched by finding `original` in the content. If an edit's
 * original text can't be found, it's skipped.
 */
function segmentContent(content: string, edits: EditSuggestion[]): Segment[] {
  // Find positions of each edit's original text
  const matches: { start: number; end: number; editIndex: number }[] = [];
  for (let i = 0; i < edits.length; i++) {
    const idx = content.indexOf(edits[i].original);
    if (idx === -1) continue;
    matches.push({ start: idx, end: idx + edits[i].original.length, editIndex: i });
  }

  // Sort by position and remove overlaps
  matches.sort((a, b) => a.start - b.start);
  const filtered: typeof matches = [];
  for (const m of matches) {
    const last = filtered[filtered.length - 1];
    if (!last || m.start >= last.end) {
      filtered.push(m);
    }
  }

  // Build segments
  const segments: Segment[] = [];
  let cursor = 0;
  for (const m of filtered) {
    if (m.start > cursor) {
      segments.push({ type: "text", text: content.slice(cursor, m.start) });
    }
    const edit = edits[m.editIndex];
    segments.push({
      type: "diff",
      editIndex: m.editIndex,
      original: edit.original,
      replacement: edit.replacement,
      reason: edit.reason,
    });
    cursor = m.end;
  }
  if (cursor < content.length) {
    segments.push({ type: "text", text: content.slice(cursor) });
  }

  return segments;
}

export default function DiffView({ content, edits, onAccept, onReject }: DiffViewProps) {
  const segments = useMemo(() => segmentContent(content, edits), [content, edits]);

  return (
    <div className="p-4 text-sm leading-relaxed" style={{ fontFamily: "ui-sans-serif, system-ui, -apple-system, sans-serif" }}>
      {segments.map((seg, i) => {
        if (seg.type === "text") {
          return (
            <span key={i} className="whitespace-pre-wrap">
              {seg.text}
            </span>
          );
        }

        return (
          <span key={i} className="inline">
            {/* Diff card rendered inline within the text flow */}
            <span className="block my-2 rounded-lg border border-border overflow-hidden bg-card shadow-sm">
              {/* Original (red) */}
              <span className="block px-3 py-1.5 bg-red-50 dark:bg-red-950/20 border-b border-border">
                <span className="text-[10px] font-semibold text-red-500 mr-2">DEL</span>
                <span className="text-red-700 dark:text-red-400 line-through whitespace-pre-wrap">{seg.original}</span>
              </span>
              {/* Replacement (green) */}
              <span className="block px-3 py-1.5 bg-green-50 dark:bg-green-950/20 border-b border-border">
                <span className="text-[10px] font-semibold text-green-500 mr-2">ADD</span>
                <span className="text-green-700 dark:text-green-400 whitespace-pre-wrap">{seg.replacement}</span>
              </span>
              {/* Reason + actions */}
              <span className="flex items-center justify-between px-3 py-1.5 gap-2">
                <span className="text-xs text-muted-foreground italic truncate">{seg.reason}</span>
                <span className="flex gap-1 shrink-0">
                  <button
                    onClick={() => onAccept(seg.editIndex)}
                    className="inline-flex items-center gap-1 text-xs font-medium py-0.5 px-2 rounded bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 hover:bg-green-200 dark:hover:bg-green-900/50 transition-colors"
                  >
                    <Check className="h-3 w-3" />
                    Accept
                  </button>
                  <button
                    onClick={() => onReject(seg.editIndex)}
                    className="inline-flex items-center gap-1 text-xs font-medium py-0.5 px-2 rounded bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 hover:bg-red-200 dark:hover:bg-red-900/50 transition-colors"
                  >
                    <X className="h-3 w-3" />
                    Reject
                  </button>
                </span>
              </span>
            </span>
          </span>
        );
      })}
    </div>
  );
}
