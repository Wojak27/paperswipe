'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { Loader2, Save, FileText, Trash2, Eye, Edit3, PenLine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import MarkdownRenderer from '@/components/markdown-editor/MarkdownRenderer';
import SketchPad from '@/components/pdf-viewer/SketchPad';
import { type Stroke } from '@/lib/drawing';
import { getWorkCache, setWorkCache } from '@/lib/workCache';

const EXAMPLE_PAPER_NOTE = `## Key Findings
-

## Methodology
-

## Relevance to My Research
-

## Questions / Follow-ups
- `;

interface PaperNotesProps {
  projectId: string;
  paperId: string;
  paperTitle?: string;
  className?: string;
}

interface PaperNote {
  id: string;
  content: string;
  updated_at: string;
}

export default function PaperNotes({
  projectId,
  paperId,
  paperTitle,
  className,
}: PaperNotesProps) {
  const [note, setNote] = useState<PaperNote | null>(null);
  const [content, setContent] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [isReadOnly, setIsReadOnly] = useState(true);
  const [isExampleNote, setIsExampleNote] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [activeTab, setActiveTab] = useState<'text' | 'sketch'>('text');
  const [sketchStrokes, setSketchStrokes] = useState<Stroke[]>([]);
  const [hasLoadedSketch, setHasLoadedSketch] = useState(false);
  const sketchSaveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastSavedSketchRef = useRef<string>("");

  const notesCacheKey = `notes:${projectId}`;
  const sketchCacheKey = `sketch:${projectId}`;

  // Fetch note on mount
  useEffect(() => {
    const fetchNote = async () => {
      setIsLoading(true);
      setError(null);

      // Check persistent cache first
      const cached = getWorkCache<{ note: PaperNote | null; content: string; updated_at: string } | null>(paperId, notesCacheKey);
      if (cached !== null) {
        if (cached.note) {
          setNote(cached.note);
          setContent(cached.content);
          setLastSaved(new Date(cached.updated_at));
          setIsExampleNote(false);
        } else {
          setNote(null);
          setContent(EXAMPLE_PAPER_NOTE);
          setLastSaved(null);
          setIsExampleNote(true);
          setIsReadOnly(true);
        }
        setIsLoading(false);
        return;
      }

      try {
        const response = await fetch(
          `/api/projects/${projectId}/papers/${encodeURIComponent(paperId)}/notes`
        );

        if (!response.ok) {
          throw new Error('Failed to fetch note');
        }

        const data = await response.json();
        if (data.note) {
          setNote(data.note);
          setContent(data.note.content || '');
          setLastSaved(new Date(data.note.updated_at));
          setIsExampleNote(false);
          setWorkCache(paperId, notesCacheKey, { note: data.note, content: data.note.content || '', updated_at: data.note.updated_at });
        } else {
          setNote(null);
          setContent(EXAMPLE_PAPER_NOTE);
          setLastSaved(null);
          setIsExampleNote(true);
          setIsReadOnly(true);
          setWorkCache(paperId, notesCacheKey, { note: null, content: '', updated_at: '' });
        }
      } catch (err) {
        console.error('Error fetching paper note:', err);
        setError('Failed to load note');
      } finally {
        setIsLoading(false);
      }
    };

    fetchNote();
  }, [projectId, paperId, notesCacheKey]);

  // Save note function
  const saveNote = useCallback(async (contentToSave: string) => {
    setIsSaving(true);
    setError(null);

    try {
      const response = await fetch(
        `/api/projects/${projectId}/papers/${encodeURIComponent(paperId)}/notes`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content: contentToSave }),
        }
      );

      if (!response.ok) {
        throw new Error('Failed to save note');
      }

      const data = await response.json();
      setNote(data.note);
      setLastSaved(new Date());
      setHasUnsavedChanges(false);
      // Update cache with saved note
      setWorkCache(paperId, notesCacheKey, { note: data.note, content: data.note.content || '', updated_at: data.note.updated_at });
    } catch (err) {
      console.error('Error saving paper note:', err);
      setError('Failed to save note');
    } finally {
      setIsSaving(false);
    }
  }, [projectId, paperId, notesCacheKey]);

  // Auto-save with debounce
  const handleContentChange = (newContent: string) => {
    // When user starts editing example note, mark as no longer example
    if (isExampleNote) {
      setIsExampleNote(false);
    }

    setContent(newContent);
    setHasUnsavedChanges(true);

    // Don't auto-save empty content
    if (!newContent.trim()) return;

    // Clear existing timeout
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }

    // Set new timeout for auto-save (2 seconds)
    saveTimeoutRef.current = setTimeout(() => {
      saveNote(newContent);
    }, 2000);
  };

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
      if (sketchSaveTimeoutRef.current) {
        clearTimeout(sketchSaveTimeoutRef.current);
      }
    };
  }, []);

  // Load sketch data from annotations API
  useEffect(() => {
    const loadSketch = async () => {
      // Check persistent cache first
      const cached = getWorkCache<Stroke[]>(paperId, sketchCacheKey);
      if (cached !== null) {
        setSketchStrokes(cached);
        lastSavedSketchRef.current = JSON.stringify(cached);
        setHasLoadedSketch(true);
        return;
      }

      try {
        const url = `/api/works/${paperId}/annotations?projectId=${projectId}`;
        const response = await fetch(url);
        if (response.ok) {
          const data = await response.json();
          let foundStrokes: Stroke[] = [];
          if (data.annotations) {
            for (const ann of data.annotations) {
              if (ann.annotation_type === 'sketch' && ann.annotation_data?.strokes) {
                foundStrokes = ann.annotation_data.strokes;
                setSketchStrokes(foundStrokes);
                lastSavedSketchRef.current = JSON.stringify(foundStrokes);
                break;
              }
            }
          }
          // Cache result (empty array if no sketch found)
          setWorkCache(paperId, sketchCacheKey, foundStrokes);
        }
      } catch (err) {
        console.error('Failed to load sketch:', err);
      } finally {
        setHasLoadedSketch(true);
      }
    };
    loadSketch();
  }, [paperId, projectId, sketchCacheKey]);

  // Auto-save sketch strokes with debounce
  useEffect(() => {
    if (!hasLoadedSketch) return;
    const currentJson = JSON.stringify(sketchStrokes);
    if (currentJson === lastSavedSketchRef.current) return;

    if (sketchSaveTimeoutRef.current) {
      clearTimeout(sketchSaveTimeoutRef.current);
    }

    sketchSaveTimeoutRef.current = setTimeout(async () => {
      try {
        await fetch(`/api/works/${paperId}/annotations`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            annotation_data: { type: 'sketch', id: `sketch-${projectId}`, strokes: sketchStrokes },
            page_number: null,
            annotation_type: 'sketch',
            project_id: projectId,
          }),
        });
        lastSavedSketchRef.current = currentJson;
        // Update sketch cache
        setWorkCache(paperId, sketchCacheKey, sketchStrokes);
      } catch (err) {
        console.error('Failed to save sketch:', err);
      }
    }, 1500);
  }, [sketchStrokes, hasLoadedSketch, paperId, projectId]);

  // Save on blur if there are unsaved changes (skip example notes)
  const handleBlur = () => {
    if (hasUnsavedChanges && !isExampleNote && content.trim()) {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
      saveNote(content);
    }
  };

  // Delete note
  const handleDelete = async () => {
    if (!note || !confirm('Delete this note?')) return;

    try {
      const response = await fetch(
        `/api/projects/${projectId}/papers/${encodeURIComponent(paperId)}/notes`,
        { method: 'DELETE' }
      );

      if (!response.ok) {
        throw new Error('Failed to delete note');
      }

      setNote(null);
      setContent(EXAMPLE_PAPER_NOTE);
      setLastSaved(null);
      setHasUnsavedChanges(false);
      setIsExampleNote(true);
      setIsReadOnly(true);
    } catch (err) {
      console.error('Error deleting paper note:', err);
      setError('Failed to delete note');
    }
  };

  // Format last saved time
  const formatLastSaved = (date: Date) => {
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const minutes = Math.floor(diff / 60000);

    if (minutes < 1) return 'Just now';
    if (minutes === 1) return '1 minute ago';
    if (minutes < 60) return `${minutes} minutes ago`;

    const hours = Math.floor(minutes / 60);
    if (hours === 1) return '1 hour ago';
    if (hours < 24) return `${hours} hours ago`;

    return date.toLocaleDateString();
  };

  if (isLoading) {
    return (
      <div className={cn('flex items-center justify-center p-4', className)}>
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className={cn('flex flex-col h-full', className)}>
      {/* Tab Bar */}
      <div className="flex items-center border-b bg-muted/30">
        <button
          onClick={() => setActiveTab('text')}
          className={cn(
            'flex items-center gap-1.5 px-3 py-2 text-sm font-medium border-b-2 transition-colors',
            activeTab === 'text'
              ? 'border-primary text-primary'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          )}
        >
          <FileText className="h-3.5 w-3.5" />
          Text
        </button>
        <button
          onClick={() => setActiveTab('sketch')}
          className={cn(
            'flex items-center gap-1.5 px-3 py-2 text-sm font-medium border-b-2 transition-colors',
            activeTab === 'sketch'
              ? 'border-primary text-primary'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          )}
        >
          <PenLine className="h-3.5 w-3.5" />
          Sketch
        </button>

        <div className="flex-1" />

        {/* Text tab actions */}
        {activeTab === 'text' && (
          <div className="flex items-center gap-1 pr-2">
            {isExampleNote ? (
              <span className="text-xs text-muted-foreground italic">
                Template — edit to save
              </span>
            ) : isSaving ? (
              <span className="text-xs text-muted-foreground flex items-center gap-1">
                <Loader2 className="h-3 w-3 animate-spin" />
                Saving...
              </span>
            ) : hasUnsavedChanges ? (
              <span className="text-xs text-yellow-600 dark:text-yellow-400">
                Unsaved
              </span>
            ) : lastSaved ? (
              <span className="text-xs text-muted-foreground">
                Saved {formatLastSaved(lastSaved)}
              </span>
            ) : null}

            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0"
              onClick={() => setIsReadOnly(!isReadOnly)}
              title={isReadOnly ? 'Edit' : 'Preview'}
            >
              {isReadOnly ? (
                <Edit3 className="h-3.5 w-3.5" />
              ) : (
                <Eye className="h-3.5 w-3.5" />
              )}
            </Button>

            {note && (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 w-7 p-0 text-red-500 hover:text-red-600 hover:bg-red-50"
                onClick={handleDelete}
                title="Delete note"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Error display */}
      {error && (
        <div className="px-3 py-2 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 text-xs">
          {error}
        </div>
      )}

      {/* Paper title context */}
      {paperTitle && (
        <div className="px-3 py-2 bg-muted/20 border-b">
          <p className="text-xs text-muted-foreground line-clamp-2">
            Notes for: <span className="font-medium">{paperTitle}</span>
          </p>
        </div>
      )}

      {/* Content area */}
      <div className="flex-1 overflow-hidden">
        {activeTab === 'text' ? (
          isReadOnly ? (
            <div className="h-full overflow-y-auto p-3">
              {content ? (
                <MarkdownRenderer content={content} />
              ) : (
                <p className="text-sm text-muted-foreground italic">
                  No notes yet. Click the edit button to add notes.
                </p>
              )}
            </div>
          ) : (
            <textarea
              ref={textareaRef}
              value={content}
              onChange={(e) => handleContentChange(e.target.value)}
              onBlur={handleBlur}
              placeholder="Add your notes about this paper...&#10;&#10;Supports full markdown: headings, bold, italic, lists, code blocks, links, and more."
              className={cn(
                'w-full h-full p-3 resize-none',
                'bg-transparent border-0 focus:outline-none focus:ring-0',
                'text-sm font-mono',
                'placeholder:text-muted-foreground/50'
              )}
            />
          )
        ) : (
          <div className="h-full overflow-y-auto p-3">
            <SketchPad
              strokes={sketchStrokes}
              onStrokesChange={setSketchStrokes}
            />
          </div>
        )}
      </div>
    </div>
  );
}
