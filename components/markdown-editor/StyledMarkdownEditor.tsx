"use client";

import {
  forwardRef,
  useRef,
  useMemo,
  useImperativeHandle,
} from "react";
import CodeMirror, { ReactCodeMirrorRef } from "@uiw/react-codemirror";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import {
  HighlightStyle,
  syntaxHighlighting,
  syntaxTree,
} from "@codemirror/language";
import { tags } from "@lezer/highlight";
import {
  EditorView,
  ViewPlugin,
  Decoration,
  DecorationSet,
  ViewUpdate,
  placeholder as cmPlaceholder,
} from "@codemirror/view";
import { RangeSetBuilder } from "@codemirror/state";
import { cn } from "@/lib/utils";

export interface EditorHandle {
  readonly value: string;
  selectionStart: number;
  selectionEnd: number;
  focus: () => void;
  setSelection: (start: number, end: number) => void;
  coordsAtPos: (
    pos: number,
  ) => { top: number; left: number; height: number } | null;
  getEditorView: () => EditorView | null;
}

interface StyledMarkdownEditorProps {
  value: string;
  onChange: (value: string) => void;
  onKeyDown?: (e: KeyboardEvent) => void;
  placeholder?: string;
  className?: string;
}

// --- Heading sizes match notes-preview-compact in globals.css ---
const markdownHighlighting = HighlightStyle.define([
  { tag: tags.heading1, fontSize: "1.25rem", fontWeight: "700" },
  { tag: tags.heading2, fontSize: "1.1rem", fontWeight: "600" },
  {
    tag: tags.heading3,
    fontSize: "1rem",
    fontWeight: "600",
    color: "hsl(var(--muted-foreground))",
  },
  { tag: tags.emphasis, fontStyle: "italic" },
  { tag: tags.strong, fontWeight: "700" },
  {
    tag: tags.strikethrough,
    textDecoration: "line-through",
    opacity: "0.6",
  },
  {
    tag: tags.monospace,
    backgroundColor: "hsl(var(--muted))",
    borderRadius: "0.25rem",
  },
  { tag: tags.link, color: "hsl(var(--primary))" },
  { tag: tags.url, opacity: "0.5", textDecoration: "underline" },
  {
    tag: tags.quote,
    fontStyle: "italic",
    color: "hsl(var(--muted-foreground))",
  },
  // HeaderMark (##) — tagged as processingInstruction by @codemirror/lang-markdown
  { tag: tags.processingInstruction, opacity: "0.35" },
]);

// --- Dim syntax marks (**, *, ~~, `, [, etc.) via decoration plugin ---
const DIM_MARK_NAMES = new Set([
  "EmphasisMark",
  "CodeMark",
  "LinkMark",
  "StrikethroughMark",
  "QuoteMark",
  "HardBreak",
  "CodeInfo",
]);

const dimDeco = Decoration.mark({ class: "cm-dim" });
const paperRefDeco = Decoration.mark({ class: "cm-paper-ref" });

const dimMarksPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = this.compute(view);
    }
    update(update: ViewUpdate) {
      if (
        update.docChanged ||
        update.viewportChanged ||
        update.selectionSet
      ) {
        this.decorations = this.compute(update.view);
      }
    }
    compute(view: EditorView): DecorationSet {
      const builder = new RangeSetBuilder<Decoration>();
      for (const { from, to } of view.visibleRanges) {
        syntaxTree(view.state).iterate({
          from,
          to,
          enter(node) {
            if (DIM_MARK_NAMES.has(node.name)) {
              builder.add(node.from, node.to, dimDeco);
            }
          },
        });
      }
      return builder.finish();
    }
  },
  { decorations: (v) => v.decorations },
);

// --- Paper reference [[Title|ID]] decoration plugin ---
const PAPER_REF_RE = /\[\[([^\]|]+)\|([^\]]+)\]\]/g;

const paperRefPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = this.compute(view);
    }
    update(update: ViewUpdate) {
      if (update.docChanged || update.viewportChanged) {
        this.decorations = this.compute(update.view);
      }
    }
    compute(view: EditorView): DecorationSet {
      const builder = new RangeSetBuilder<Decoration>();
      const doc = view.state.doc;
      for (const { from, to } of view.visibleRanges) {
        const text = doc.sliceString(from, to);
        PAPER_REF_RE.lastIndex = 0;
        let match;
        while ((match = PAPER_REF_RE.exec(text)) !== null) {
          const start = from + match.index;
          const titleStart = start + 2;
          const titleEnd = titleStart + match[1].length;
          const end = start + match[0].length;
          builder.add(start, start + 2, dimDeco); // [[
          builder.add(titleStart, titleEnd, paperRefDeco); // Title
          builder.add(titleEnd, end, dimDeco); // |ID]]
        }
      }
      return builder.finish();
    }
  },
  { decorations: (v) => v.decorations },
);

// --- Editor theme ---
const editorTheme = EditorView.theme({
  "&": {
    fontSize: "0.875rem",
    fontFamily: "ui-sans-serif, system-ui, -apple-system, sans-serif",
    backgroundColor: "transparent",
    height: "100%",
  },
  "&.cm-focused": {
    outline: "none",
  },
  ".cm-scroller": {
    overflow: "auto",
    height: "100%",
    fontFamily: "ui-sans-serif, system-ui, -apple-system, sans-serif",
  },
  ".cm-content": {
    fontFamily: "ui-sans-serif, system-ui, -apple-system, sans-serif",
    lineHeight: "1.625",
    padding: "1rem",
    caretColor: "hsl(var(--foreground))",
    color: "hsl(var(--foreground))",
  },
  ".cm-line": {
    padding: "0",
  },
  ".cm-cursor": {
    borderLeftColor: "hsl(var(--foreground))",
  },
  ".cm-selectionBackground": {
    backgroundColor: "hsl(var(--primary) / 0.2) !important",
  },
  "&.cm-focused .cm-selectionBackground": {
    backgroundColor: "hsl(var(--primary) / 0.2) !important",
  },
  ".cm-activeLine": {
    backgroundColor: "transparent",
  },
  ".cm-activeLineGutter": {
    backgroundColor: "transparent",
  },
  ".cm-gutters": {
    display: "none",
  },
  // Dimmed syntax characters
  ".cm-dim": {
    opacity: "0.35",
  },
  // Paper references
  ".cm-paper-ref": {
    color: "#8b5cf6",
    fontWeight: "500",
  },
  // Placeholder
  ".cm-placeholder": {
    color: "hsl(var(--muted-foreground) / 0.5)",
    fontStyle: "normal",
  },
});

const StyledMarkdownEditor = forwardRef<
  EditorHandle,
  StyledMarkdownEditorProps
>(({ value, onChange, onKeyDown, placeholder, className }, ref) => {
  const cmRef = useRef<ReactCodeMirrorRef>(null);
  const onKeyDownRef = useRef(onKeyDown);
  onKeyDownRef.current = onKeyDown;

  // Store pending selectionStart for the setter pattern
  const pendingSelStart = useRef(0);

  const extensions = useMemo(() => {
    const exts = [
      markdown({ base: markdownLanguage }),
      syntaxHighlighting(markdownHighlighting),
      editorTheme,
      EditorView.lineWrapping,
      dimMarksPlugin,
      paperRefPlugin,
      // Pass keyboard events to parent handler
      EditorView.domEventHandlers({
        keydown(event) {
          if (onKeyDownRef.current) {
            onKeyDownRef.current(event);
            if (event.defaultPrevented) return true;
          }
          return false;
        },
      }),
    ];
    if (placeholder) {
      exts.push(cmPlaceholder(placeholder));
    }
    return exts;
  }, [placeholder]);

  // Expose textarea-compatible imperative handle
  useImperativeHandle(
    ref,
    () => {
      const getView = () => cmRef.current?.view ?? null;
      return {
        get value() {
          return getView()?.state.doc.toString() ?? "";
        },
        get selectionStart() {
          return getView()?.state.selection.main.from ?? 0;
        },
        set selectionStart(pos: number) {
          pendingSelStart.current = pos;
        },
        get selectionEnd() {
          return getView()?.state.selection.main.to ?? 0;
        },
        set selectionEnd(pos: number) {
          const view = getView();
          if (view) {
            view.dispatch({
              selection: { anchor: pendingSelStart.current, head: pos },
            });
          }
        },
        focus() {
          getView()?.focus();
        },
        setSelection(start: number, end: number) {
          const view = getView();
          if (view) {
            view.dispatch({ selection: { anchor: start, head: end } });
          }
        },
        coordsAtPos(pos: number) {
          const view = getView();
          if (!view) return null;
          const coords = view.coordsAtPos(pos);
          if (!coords) return null;
          const rect = view.dom.getBoundingClientRect();
          return {
            top: coords.top - rect.top,
            left: coords.left - rect.left,
            height: coords.bottom - coords.top,
          };
        },
        getEditorView() {
          return getView();
        },
      };
    },
    [],
  );

  return (
    <div className={cn("relative w-full h-full", className)}>
      <CodeMirror
        ref={cmRef}
        value={value}
        onChange={onChange}
        extensions={extensions}
        basicSetup={{
          lineNumbers: false,
          foldGutter: false,
          highlightActiveLine: false,
          highlightActiveLineGutter: false,
          dropCursor: true,
          allowMultipleSelections: false,
          indentOnInput: false,
          bracketMatching: false,
          closeBrackets: false,
          autocompletion: false,
          rectangularSelection: false,
          crosshairCursor: false,
          highlightSelectionMatches: false,
          searchKeymap: false,
          history: true,
        }}
        className="h-full [&_.cm-editor]:h-full [&_.cm-scroller]:h-full"
      />
    </div>
  );
});

StyledMarkdownEditor.displayName = "StyledMarkdownEditor";

export default StyledMarkdownEditor;
