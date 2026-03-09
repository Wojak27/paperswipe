"use client";

import {
  forwardRef,
  useRef,
  useCallback,
  useEffect,
  useMemo,
  useImperativeHandle,
} from "react";
import { cn } from "@/lib/utils";

export interface EditorHighlight {
  original: string;
  index: number;
}

interface StyledMarkdownEditorProps {
  value: string;
  onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onSelect?: (e: React.SyntheticEvent<HTMLTextAreaElement>) => void;
  onClick?: (e: React.MouseEvent<HTMLTextAreaElement>) => void;
  placeholder?: string;
  className?: string;
  highlights?: EditorHighlight[];
  onHighlightClick?: (index: number, rect: DOMRect) => void;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Style inline markdown (bold, italic, code, strikethrough, links).
 * Operates on already-escaped HTML text.
 * IMPORTANT: Only uses inline <span> elements with layout-neutral CSS.
 */
function styleInline(escaped: string): string {
  let result = escaped;

  // Inline code: `code`
  result = result.replace(
    /`([^`]+)`/g,
    '<span class="sme-code"><span class="sme-dim">`</span>$1<span class="sme-dim">`</span></span>',
  );

  // Bold: **text**
  result = result.replace(
    /\*\*(.+?)\*\*/g,
    '<span class="sme-bold"><span class="sme-dim">**</span>$1<span class="sme-dim">**</span></span>',
  );

  // Bold: __text__
  result = result.replace(
    /__(.+?)__/g,
    '<span class="sme-bold"><span class="sme-dim">__</span>$1<span class="sme-dim">__</span></span>',
  );

  // Italic: *text* (not inside **)
  result = result.replace(
    /(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)/g,
    '<span class="sme-italic"><span class="sme-dim">*</span>$1<span class="sme-dim">*</span></span>',
  );

  // Italic: _text_ (not inside __)
  result = result.replace(
    /(?<!_)_(?!_)(.+?)(?<!_)_(?!_)/g,
    '<span class="sme-italic"><span class="sme-dim">_</span>$1<span class="sme-dim">_</span></span>',
  );

  // Strikethrough: ~~text~~
  result = result.replace(
    /~~(.+?)~~/g,
    '<span class="sme-strike"><span class="sme-dim">~~</span>$1<span class="sme-dim">~~</span></span>',
  );

  // Paper references: [[Title|ID]]
  result = result.replace(
    /\[\[([^\]|]+)\|([^\]]+)\]\]/g,
    '<span class="sme-paper-ref"><span class="sme-dim">[[</span>$1<span class="sme-dim">|$2]]</span></span>',
  );

  // Links: [text](url)
  result = result.replace(
    /\[([^\]]+)\]\(([^)]+)\)/g,
    '<span class="sme-link"><span class="sme-dim">[</span>$1<span class="sme-dim">](</span><span class="sme-url">$2</span><span class="sme-dim">)</span></span>',
  );

  return result;
}

/**
 * Style a single line of markdown into inline HTML spans.
 * CRITICAL: No block elements, no margins, no padding, no font-size changes.
 * Only inline spans with layout-neutral properties.
 */
function styleLine(line: string, inCodeBlock: boolean): string {
  const escaped = escapeHtml(line);

  // Empty line — just return empty string, the \n handles spacing
  if (!line) {
    return "";
  }

  // Inside code block
  if (inCodeBlock) {
    if (/^```/.test(line)) {
      return `<span class="sme-fence">${escaped}</span>`;
    }
    return `<span class="sme-codeblock">${escaped}</span>`;
  }

  // Code fence opening
  if (/^```/.test(line)) {
    return `<span class="sme-fence">${escaped}</span>`;
  }

  // Horizontal rule
  if (/^(-{3,}|_{3,}|\*{3,})\s*$/.test(line)) {
    return `<span class="sme-hr">${escaped}</span>`;
  }

  // Headings
  const headingMatch = line.match(/^(#{1,3})\s/);
  if (headingMatch) {
    const level = headingMatch[1].length;
    const hashEsc = escapeHtml(headingMatch[1]);
    const rest = escapeHtml(line.slice(headingMatch[0].length));
    const styledRest = styleInline(rest);
    return `<span class="sme-h${level}"><span class="sme-dim">${hashEsc} </span>${styledRest}</span>`;
  }

  // Task list: - [ ] or - [x]
  const taskMatch = line.match(/^(\s*[-*])\s\[([ xX])\]\s/);
  if (taskMatch) {
    const prefix = escapeHtml(taskMatch[1]);
    const checked = taskMatch[2] !== " ";
    const rest = escapeHtml(line.slice(taskMatch[0].length));
    const styledRest = styleInline(rest);
    const checkClass = checked ? "sme-task-checked" : "sme-task-unchecked";
    const checkMark = escapeHtml(taskMatch[2]);
    return `<span class="sme-dim">${prefix} </span><span class="${checkClass}">[${checkMark}]</span> ${styledRest}`;
  }

  // Unordered list
  const ulMatch = line.match(/^(\s*)([-*+])\s/);
  if (ulMatch) {
    const indent = escapeHtml(ulMatch[1]);
    const marker = escapeHtml(ulMatch[2]);
    const rest = escapeHtml(line.slice(ulMatch[0].length));
    const styledRest = styleInline(rest);
    return `${indent}<span class="sme-bullet">${marker}</span> ${styledRest}`;
  }

  // Ordered list
  const olMatch = line.match(/^(\s*)(\d+\.)\s/);
  if (olMatch) {
    const indent = escapeHtml(olMatch[1]);
    const num = escapeHtml(olMatch[2]);
    const rest = escapeHtml(line.slice(olMatch[0].length));
    const styledRest = styleInline(rest);
    return `${indent}<span class="sme-bullet">${num}</span> ${styledRest}`;
  }

  // Blockquote
  const quoteMatch = line.match(/^(\s*>+)\s?/);
  if (quoteMatch) {
    const marker = escapeHtml(quoteMatch[1]);
    const rest = escapeHtml(line.slice(quoteMatch[0].length));
    const styledRest = styleInline(rest);
    return `<span class="sme-quote"><span class="sme-dim">${marker} </span>${styledRest}</span>`;
  }

  // Plain line
  return styleInline(escaped);
}

function highlightMarkdown(text: string): string {
  const lines = text.split("\n");
  let inCodeBlock = false;
  const styledLines: string[] = [];

  for (const line of lines) {
    if (/^```/.test(line)) {
      styledLines.push(styleLine(line, inCodeBlock));
      inCodeBlock = !inCodeBlock;
    } else {
      styledLines.push(styleLine(line, inCodeBlock));
    }
  }

  // Join with actual newline characters — the pre-wrap container handles line breaks
  return styledLines.join("\n");
}

/**
 * Apply highlight spans around text matching each highlight's original string.
 * Works on the raw value (pre-HTML) by finding positions in the plain text
 * and inserting markers, then escaping.
 *
 * Instead, we work on the final HTML by escaping the original text and
 * finding it in the styled output.
 */
function applyHighlights(
  styledHtml: string,
  value: string,
  highlights: EditorHighlight[],
): string {
  if (!highlights.length) return styledHtml;

  // We need to find each highlight's original text in the raw value,
  // then mark those character ranges in the styled HTML.
  // Since the styled HTML preserves text content (just wraps in spans),
  // we can work by finding the escaped original in the output.

  let result = styledHtml;
  for (const h of highlights) {
    // Check the original text exists in the raw value
    if (!value.includes(h.original)) continue;

    const escaped = escapeHtml(h.original);
    // Only highlight the first occurrence
    const idx = result.indexOf(escaped);
    if (idx === -1) continue;

    const before = result.slice(0, idx);
    const after = result.slice(idx + escaped.length);
    result =
      before +
      `<span class="sme-edit-highlight" data-edit-index="${h.index}">${escaped}</span>` +
      after;
  }

  return result;
}

/**
 * Styles for the editor.
 * CRITICAL: All classes use ONLY layout-neutral properties.
 * NO margin, padding, font-size, line-height, border, display:block, or
 * anything else that would cause the backdrop text to flow differently
 * from the textarea text.
 */
const editorStyles = `
.sme-container {
  font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;
  font-size: 0.875rem;
  line-height: 1.625;
}
.sme-backdrop {
  white-space: pre-wrap;
  word-break: break-word;
  color: hsl(var(--foreground));
}
.sme-textarea {
  white-space: pre-wrap;
  word-break: break-word;
}

/* Dim markers (syntax characters) */
.sme-dim { opacity: 0.35; }

/* Headings */
.sme-h1 { font-weight: 700; font-size: 1.25rem; }
.sme-h2 { font-weight: 600; font-size: 1.125rem; }
.sme-h3 { font-weight: 600; font-size: 1rem; }

/* Lists */
.sme-bullet { color: hsl(var(--primary)); font-weight: 600; }

/* Task list */
.sme-task-checked { color: #16a34a; font-weight: 600; }
.dark .sme-task-checked { color: #4ade80; }
.sme-task-unchecked { opacity: 0.4; }

/* Blockquote */
.sme-quote {
  color: hsl(var(--muted-foreground));
  font-style: italic;
}

/* Inline code */
.sme-code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  background: hsl(var(--muted));
  border-radius: 0.25rem;
}

/* Code block lines */
.sme-codeblock {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  background: hsl(var(--muted) / 0.5);
}

/* Code fence */
.sme-fence {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  opacity: 0.4;
}

/* Horizontal rule */
.sme-hr {
  opacity: 0.3;
  text-decoration: line-through;
}

/* Links */
.sme-link { color: hsl(var(--primary)); }
.sme-url { opacity: 0.5; text-decoration: underline; }

/* Paper references */
.sme-paper-ref { color: #8b5cf6; font-weight: 500; }
.dark .sme-paper-ref { color: #a78bfa; }

/* Strikethrough */
.sme-strike { text-decoration: line-through; opacity: 0.6; }

/* Bold & Italic */
.sme-bold { font-weight: 700; }
.sme-italic { font-style: italic; }

/* Edit highlights */
.sme-edit-highlight {
  background: rgba(251, 191, 36, 0.3);
  border-bottom: 2px solid rgb(245, 158, 11);
  cursor: pointer;
  pointer-events: auto;
}
.dark .sme-edit-highlight {
  background: rgba(251, 191, 36, 0.2);
  border-bottom-color: rgb(251, 191, 36);
}
`;

const StyledMarkdownEditor = forwardRef<
  HTMLTextAreaElement,
  StyledMarkdownEditorProps
>(
  (
    { value, onChange, onKeyDown, onSelect, onClick, placeholder, className, highlights, onHighlightClick },
    ref,
  ) => {
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const backdropRef = useRef<HTMLDivElement>(null);

    useImperativeHandle(ref, () => textareaRef.current!);

    const handleScroll = useCallback(() => {
      if (textareaRef.current && backdropRef.current) {
        backdropRef.current.scrollTop = textareaRef.current.scrollTop;
        backdropRef.current.scrollLeft = textareaRef.current.scrollLeft;
      }
    }, []);

    useEffect(() => {
      const textarea = textareaRef.current;
      if (!textarea) return;
      textarea.addEventListener("scroll", handleScroll);
      return () => textarea.removeEventListener("scroll", handleScroll);
    }, [handleScroll]);

    const styledHtml = useMemo(() => {
      let html = highlightMarkdown(value);
      if (highlights && highlights.length > 0) {
        html = applyHighlights(html, value, highlights);
      }
      return html;
    }, [value, highlights]);

    const showPlaceholder = !value;

    const handleBackdropClick = useCallback(
      (e: React.MouseEvent<HTMLDivElement>) => {
        const target = e.target as HTMLElement;
        const highlightEl = target.closest('.sme-edit-highlight') as HTMLElement | null;
        if (highlightEl && onHighlightClick) {
          const idx = parseInt(highlightEl.getAttribute('data-edit-index') || '-1', 10);
          if (idx >= 0) {
            const rect = highlightEl.getBoundingClientRect();
            onHighlightClick(idx, rect);
          }
        }
      },
      [onHighlightClick],
    );

    const hasHighlights = highlights && highlights.length > 0;

    return (
      <div className={cn("relative w-full h-full sme-container", className)}>
        <style>{editorStyles}</style>

        {/* Styled backdrop — single pre-wrap block, no block elements */}
        <div
          ref={backdropRef}
          aria-hidden={!hasHighlights}
          onClick={hasHighlights ? handleBackdropClick : undefined}
          className={cn(
            "sme-backdrop absolute inset-0 overflow-hidden py-4 px-4",
            hasHighlights ? "pointer-events-auto" : "pointer-events-none",
          )}
          dangerouslySetInnerHTML={{ __html: styledHtml }}
        />

        {/* Placeholder */}
        {showPlaceholder && placeholder && (
          <div
            className="absolute inset-0 py-4 px-4 text-sm text-muted-foreground/50 pointer-events-none"
            style={{
              fontFamily: "ui-sans-serif, system-ui, -apple-system, sans-serif",
              lineHeight: "1.625",
            }}
          >
            {placeholder}
          </div>
        )}

        {/* Transparent textarea */}
        <textarea
          ref={textareaRef}
          value={value}
          onChange={onChange}
          onKeyDown={onKeyDown}
          onSelect={onSelect}
          onClick={onClick}
          className={cn(
            "sme-textarea absolute inset-0 w-full h-full py-4 px-4 bg-transparent border-none resize-none outline-none text-transparent caret-foreground selection:bg-primary/20",
            hasHighlights && "pointer-events-none",
          )}
          style={{
            fontFamily: "ui-sans-serif, system-ui, -apple-system, sans-serif",
            fontSize: "0.875rem",
            lineHeight: "1.625",
            wordBreak: "break-word",
            whiteSpace: "pre-wrap",
          }}
          spellCheck={false}
        />
      </div>
    );
  },
);

StyledMarkdownEditor.displayName = "StyledMarkdownEditor";

export default StyledMarkdownEditor;
