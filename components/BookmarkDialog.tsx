'use client';

import { useState } from 'react';
import { Button } from './ui/button';
import ProjectPicker from './ProjectPicker';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';
import { Bookmark, FolderPlus } from 'lucide-react';

interface BookmarkDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (projectId: string | null) => void;
  paperTitle: string;
}

export default function BookmarkDialog({ open, onClose, onConfirm, paperTitle }: BookmarkDialogProps) {
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [mode, setMode] = useState<'choose' | 'project'>('choose');

  const handleBookmarkOnly = async () => {
    setSaving(true);
    await onConfirm(null); // null means bookmark without project
    setSaving(false);
    onClose();
    setMode('choose'); // Reset for next time
  };

  const handleSaveToProject = async () => {
    if (!selectedProjectId) return;

    setSaving(true);
    await onConfirm(selectedProjectId);
    // Cache the last-used project for future picker sessions
    try {
      localStorage.setItem('paperswipe-last-project', selectedProjectId);
    } catch {}
    setSaving(false);
    onClose();
    setMode('choose'); // Reset for next time
  };

  const handleClose = () => {
    onClose();
    setMode('choose'); // Reset when closing
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Save Paper</DialogTitle>
          <DialogDescription>
            {mode === 'choose'
              ? 'Choose how to save this paper'
              : 'Choose a project to save this paper to'
            }
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 mt-4">
          <div className="p-3 bg-secondary rounded-lg">
            <p className="text-sm font-medium line-clamp-2">{paperTitle}</p>
          </div>

          {mode === 'choose' ? (
            <div className="flex flex-col gap-3">
              <Button
                variant="outline"
                className="h-auto py-4 flex flex-col items-start gap-2"
                onClick={handleBookmarkOnly}
                disabled={saving}
              >
                <div className="flex items-center gap-2">
                  <Bookmark className="w-5 h-5" />
                  <span className="font-semibold">Save as Bookmark</span>
                </div>
                <span className="text-xs text-muted-foreground text-left">
                  Quick save without organizing into a project
                </span>
              </Button>

              <Button
                variant="outline"
                className="h-auto py-4 flex flex-col items-start gap-2"
                onClick={() => setMode('project')}
                disabled={saving}
              >
                <div className="flex items-center gap-2">
                  <FolderPlus className="w-5 h-5" />
                  <span className="font-semibold">Save to Project</span>
                </div>
                <span className="text-xs text-muted-foreground text-left">
                  Organize this paper into a project collection
                </span>
              </Button>

              <Button variant="outline" onClick={handleClose} className="mt-2">
                Cancel
              </Button>
            </div>
          ) : (
            <>
              <ProjectPicker
                selectedProjectId={selectedProjectId}
                onSelectProject={setSelectedProjectId}
              />

              <div className="flex gap-2 justify-end">
                <Button variant="outline" onClick={() => setMode('choose')}>
                  Back
                </Button>
                <Button
                  onClick={handleSaveToProject}
                  disabled={!selectedProjectId || saving}
                >
                  {saving ? 'Saving...' : 'Save to Project'}
                </Button>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
