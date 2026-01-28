'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { Loader2, Save, FileText, Trash2, Eye, Edit3 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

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
  const [isReadOnly, setIsReadOnly] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Fetch note on mount
  useEffect(() => {
    const fetchNote = async () => {
      setIsLoading(true);
      setError(null);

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
        } else {
          setNote(null);
          setContent('');
          setLastSaved(null);
        }
      } catch (err) {
        console.error('Error fetching paper note:', err);
        setError('Failed to load note');
      } finally {
        setIsLoading(false);
      }
    };

    fetchNote();
  }, [projectId, paperId]);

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
    } catch (err) {
      console.error('Error saving paper note:', err);
      setError('Failed to save note');
    } finally {
      setIsSaving(false);
    }
  }, [projectId, paperId]);

  // Auto-save with debounce
  const handleContentChange = (newContent: string) => {
    setContent(newContent);
    setHasUnsavedChanges(true);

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
    };
  }, []);

  // Save on blur if there are unsaved changes
  const handleBlur = () => {
    if (hasUnsavedChanges) {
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
      setContent('');
      setLastSaved(null);
      setHasUnsavedChanges(false);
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
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b bg-muted/30">
        <div className="flex items-center gap-2 min-w-0">
          <FileText className="h-4 w-4 text-muted-foreground flex-shrink-0" />
          <span className="text-sm font-medium truncate">
            Paper Notes
          </span>
        </div>

        <div className="flex items-center gap-1">
          {/* Save status */}
          {isSaving ? (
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

          {/* Toggle read-only */}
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

          {/* Delete button */}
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
        {isReadOnly ? (
          <div className="h-full overflow-y-auto p-3">
            {content ? (
              <div className="prose prose-sm dark:prose-invert max-w-none">
                {/* Simple markdown-style rendering */}
                {content.split('\n').map((line, i) => {
                  if (line.startsWith('# ')) {
                    return <h1 key={i} className="text-lg font-bold mt-4 mb-2">{line.slice(2)}</h1>;
                  }
                  if (line.startsWith('## ')) {
                    return <h2 key={i} className="text-base font-semibold mt-3 mb-1">{line.slice(3)}</h2>;
                  }
                  if (line.startsWith('### ')) {
                    return <h3 key={i} className="text-sm font-semibold mt-2 mb-1">{line.slice(4)}</h3>;
                  }
                  if (line.startsWith('- ') || line.startsWith('* ')) {
                    return <li key={i} className="ml-4">{line.slice(2)}</li>;
                  }
                  if (line.trim() === '') {
                    return <br key={i} />;
                  }
                  return <p key={i} className="mb-1">{line}</p>;
                })}
              </div>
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
            placeholder="Add your notes about this paper...&#10;&#10;Supports basic markdown:&#10;# Heading&#10;## Subheading&#10;- List items"
            className={cn(
              'w-full h-full p-3 resize-none',
              'bg-transparent border-0 focus:outline-none focus:ring-0',
              'text-sm font-mono',
              'placeholder:text-muted-foreground/50'
            )}
          />
        )}
      </div>
    </div>
  );
}
