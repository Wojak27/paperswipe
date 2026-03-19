import { useState, useRef, useCallback, useEffect } from "react";
import type { EditorHandle } from "@/components/markdown-editor/StyledMarkdownEditor";

export interface PaperSuggestion {
  id: string; // OpenAlex work ID, e.g. "W2741809807"
  title: string;
}

interface AutocompleteState {
  isOpen: boolean;
  query: string;
  suggestions: PaperSuggestion[];
  selectedIndex: number;
  position: { top: number; left: number };
  triggerStart: number; // character index of the opening `[[`
}

const INITIAL_STATE: AutocompleteState = {
  isOpen: false,
  query: "",
  suggestions: [],
  selectedIndex: 0,
  position: { top: 0, left: 0 },
  triggerStart: -1,
};

export function usePaperAutocomplete(
  textareaRef: React.RefObject<EditorHandle | null>,
  allPapers: PaperSuggestion[],
  editContent: string,
  setEditContent: (content: string) => void,
) {
  const [state, setState] = useState<AutocompleteState>(INITIAL_STATE);
  const stateRef = useRef(state);
  stateRef.current = state;

  const close = useCallback(() => {
    setState(INITIAL_STATE);
  }, []);

  const checkForTrigger = useCallback(() => {
    const ta = textareaRef.current;
    if (!ta) return;

    const { selectionStart, value } = ta;
    const textBeforeCursor = value.substring(0, selectionStart);
    const lastOpen = textBeforeCursor.lastIndexOf("[[");

    if (lastOpen === -1) {
      if (stateRef.current.isOpen) close();
      return;
    }

    // Check there's no `]]` or newline between `[[` and cursor
    const textBetween = textBeforeCursor.substring(lastOpen + 2);
    if (textBetween.includes("]]") || textBetween.includes("\n")) {
      if (stateRef.current.isOpen) close();
      return;
    }

    const query = textBetween;
    const coords = ta.coordsAtPos(lastOpen);
    if (!coords) {
      if (stateRef.current.isOpen) close();
      return;
    }

    // Filter project papers by query (case-insensitive substring)
    const q = query.toLowerCase();
    const matches =
      q.length === 0
        ? allPapers.slice(0, 8)
        : allPapers.filter((p) => p.title.toLowerCase().includes(q)).slice(0, 8);

    setState({
      isOpen: true,
      query,
      triggerStart: lastOpen,
      position: {
        top: coords.top + coords.height + 4,
        left: coords.left,
      },
      selectedIndex: 0,
      suggestions: matches,
    });
  }, [textareaRef, allPapers, close]);

  const select = useCallback(
    (suggestion: PaperSuggestion) => {
      const ta = textareaRef.current;
      if (!ta) return;

      const { triggerStart } = stateRef.current;
      if (triggerStart === -1) return;

      const cursorPos = ta.selectionStart;
      const value = ta.value;

      // Sanitize pipe chars in title
      const safeTitle = suggestion.title.replace(/\|/g, "-");
      const reference = `[[${safeTitle}|${suggestion.id}]]`;
      const newValue =
        value.substring(0, triggerStart) +
        reference +
        value.substring(cursorPos);

      setEditContent(newValue);
      close();

      const newCursorPos = triggerStart + reference.length;
      requestAnimationFrame(() => {
        ta.focus();
        ta.selectionStart = newCursorPos;
        ta.selectionEnd = newCursorPos;
      });
    },
    [textareaRef, setEditContent, close],
  );

  // Handle keyboard navigation within dropdown
  const handleKeyDown = useCallback(
    (e: { key: string; preventDefault: () => void }): boolean => {
      const s = stateRef.current;
      if (!s.isOpen) return false;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        setState((prev) => ({
          ...prev,
          selectedIndex: Math.min(
            prev.selectedIndex + 1,
            prev.suggestions.length - 1,
          ),
        }));
        return true;
      }

      if (e.key === "ArrowUp") {
        e.preventDefault();
        setState((prev) => ({
          ...prev,
          selectedIndex: Math.max(prev.selectedIndex - 1, 0),
        }));
        return true;
      }

      if (e.key === "Enter" || e.key === "Tab") {
        if (s.suggestions.length > 0) {
          e.preventDefault();
          select(s.suggestions[s.selectedIndex]);
          return true;
        }
      }

      if (e.key === "Escape") {
        e.preventDefault();
        close();
        return true;
      }

      return false;
    },
    [select, close],
  );

  // Close when component unmounts
  useEffect(() => {
    return () => close();
  }, [close]);

  return {
    isOpen: state.isOpen,
    suggestions: state.suggestions,
    selectedIndex: state.selectedIndex,
    position: state.position,
    query: state.query,
    checkForTrigger,
    handleKeyDown,
    select,
    close,
  };
}
