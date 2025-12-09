'use client';

import { useState, useEffect } from 'react';
import { Button } from './ui/button';
import { useToast } from './ui/toast';
import { Loader2, Plus, Trash2, Lock } from 'lucide-react';

interface ProjectNote {
  id: string;
  title: string;
  content: string;
  created_at: string;
  updated_at: string;
}

interface ProjectNotesProps {
  projectId: string;
  userTier: 'free' | 'pro' | 'lifetime';
}

export default function ProjectNotes({ projectId, userTier }: ProjectNotesProps) {
  const [notes, setNotes] = useState<ProjectNote[]>([]);
  const [selectedNote, setSelectedNote] = useState<ProjectNote | null>(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const { showToast } = useToast();

  // Fetch notes on mount
  useEffect(() => {
    fetchNotes();
  }, [projectId]);

  // Update local state when selected note changes
  useEffect(() => {
    if (selectedNote) {
      setEditTitle(selectedNote.title);
      setEditContent(selectedNote.content);
    }
  }, [selectedNote]);

  const fetchNotes = async () => {
    try {
      setLoading(true);
      const response = await fetch(`/api/projects/${projectId}/notes`);

      if (!response.ok) {
        throw new Error('Failed to fetch notes');
      }

      const data = await response.json();
      setNotes(data.notes || []);

      // Select first note if available
      if (data.notes?.length > 0 && !selectedNote) {
        setSelectedNote(data.notes[0]);
      }
    } catch (error) {
      console.error('[ProjectNotes] Error fetching notes:', error);
      showToast({
        message: 'Failed to load notes',
        type: 'error',
      });
    } finally {
      setLoading(false);
    }
  };

  const createNote = async () => {
    try {
      setCreating(true);
      const response = await fetch(`/api/projects/${projectId}/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Untitled Note',
          content: '',
        }),
      });

      if (response.status === 402) {
        // Payment required - user at free tier limit
        showToast({
          message: 'You\'ve reached your note limit. Upgrade to Pro to create unlimited notes.',
          type: 'error',
        });
        return;
      }

      if (!response.ok) {
        throw new Error('Failed to create note');
      }

      const data = await response.json();
      const newNote = data.note;

      setNotes(prev => [...prev, newNote]);
      setSelectedNote(newNote);

      showToast({
        message: 'Note created',
        type: 'success',
      });
    } catch (error) {
      console.error('[ProjectNotes] Error creating note:', error);
      showToast({
        message: 'Failed to create note',
        type: 'error',
      });
    } finally {
      setCreating(false);
    }
  };

  const updateNote = async () => {
    if (!selectedNote) return;

    try {
      setSaving(true);
      const response = await fetch(`/api/projects/${projectId}/notes/${selectedNote.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: editTitle || 'Untitled Note',
          content: editContent,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to update note');
      }

      const data = await response.json();
      const updatedNote = data.note;

      setNotes(prev =>
        prev.map(n => n.id === updatedNote.id ? updatedNote : n)
      );
      setSelectedNote(updatedNote);

      showToast({
        message: 'Note saved',
        type: 'success',
      });
    } catch (error) {
      console.error('[ProjectNotes] Error updating note:', error);
      showToast({
        message: 'Failed to save note',
        type: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const deleteNote = async (noteId: string) => {
    if (!confirm('Delete this note? This cannot be undone.')) {
      return;
    }

    try {
      setDeleting(noteId);
      const response = await fetch(`/api/projects/${projectId}/notes/${noteId}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error('Failed to delete note');
      }

      setNotes(prev => prev.filter(n => n.id !== noteId));

      if (selectedNote?.id === noteId) {
        // Select first remaining note or null
        const remaining = notes.filter(n => n.id !== noteId);
        setSelectedNote(remaining.length > 0 ? remaining[0] : null);
      }

      showToast({
        message: 'Note deleted',
        type: 'success',
      });
    } catch (error) {
      console.error('[ProjectNotes] Error deleting note:', error);
      showToast({
        message: 'Failed to delete note',
        type: 'error',
      });
    } finally {
      setDeleting(null);
    }
  };

  // Check if at free tier limit
  const canCreateNote = userTier !== 'free' || notes.length < 1;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="h-full flex gap-4">
      {/* Notes list sidebar */}
      <div className="w-48 border-r flex flex-col">
        <div className="p-3 border-b flex items-center justify-between">
          <h3 className="font-semibold text-sm">Notes</h3>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 w-7 p-0"
            onClick={createNote}
            disabled={!canCreateNote || creating}
          >
            {creating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
          </Button>
        </div>

        {/* Notes list */}
        <div className="flex-1 overflow-y-auto">
          {notes.length === 0 ? (
            <div className="p-3 text-center text-xs text-muted-foreground">
              {userTier === 'free' ? 'Create your first note' : 'No notes yet'}
            </div>
          ) : (
            <div className="space-y-1 p-2">
              {notes.map(note => (
                <button
                  key={note.id}
                  onClick={() => setSelectedNote(note)}
                  className={`w-full text-left px-2 py-2 rounded text-sm truncate transition-colors ${
                    selectedNote?.id === note.id
                      ? 'bg-primary text-primary-foreground'
                      : 'hover:bg-secondary text-foreground'
                  }`}
                  title={note.title}
                >
                  {note.title || 'Untitled Note'}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Free tier indicator */}
        {userTier === 'free' && notes.length >= 1 && (
          <div className="p-3 border-t bg-muted/50 text-xs">
            <div className="flex items-center gap-2 text-muted-foreground mb-2">
              <Lock className="h-3 w-3" />
              <span>1 note max</span>
            </div>
            <p className="text-xs text-muted-foreground">
              Upgrade to Pro for unlimited notes
            </p>
          </div>
        )}
      </div>

      {/* Editor area */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {selectedNote ? (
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
                <Button
                  size="sm"
                  variant={showPreview ? 'secondary' : 'ghost'}
                  onClick={() => setShowPreview(!showPreview)}
                  className="h-8 text-xs"
                >
                  {showPreview ? 'Edit' : 'Preview'}
                </Button>
                <Button
                  size="sm"
                  onClick={updateNote}
                  disabled={saving}
                  className="h-8 text-xs"
                >
                  {saving ? (
                    <>
                      <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                      Saving
                    </>
                  ) : (
                    'Save'
                  )}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => deleteNote(selectedNote.id)}
                  disabled={deleting !== null}
                  className="h-8 w-8 p-0 text-destructive hover:bg-destructive/10"
                >
                  {deleting === selectedNote.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4" />
                  )}
                </Button>
              </div>
            </div>

            {/* Editor or preview */}
            <div className="flex-1 overflow-hidden">
              {showPreview ? (
                <div className="h-full overflow-y-auto p-4">
                  <div className="prose prose-sm dark:prose-invert max-w-none">
                    <div className="whitespace-pre-wrap text-sm text-foreground">
                      {editContent}
                    </div>
                  </div>
                </div>
              ) : (
                <textarea
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  placeholder="Write your notes here... Markdown supported."
                  className="w-full h-full p-4 bg-background border-none resize-none outline-none text-sm font-mono"
                />
              )}
            </div>

            {/* Footer with stats */}
            <div className="border-t px-4 py-2 bg-muted/30 text-xs text-muted-foreground flex justify-between">
              <span>{editContent.length} characters</span>
              <span>
                Updated {new Date(selectedNote.updated_at).toLocaleDateString()}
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
                  'Create First Note'
                )}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
