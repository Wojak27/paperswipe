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

interface BookmarkDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (projectId: string) => void;
  paperTitle: string;
}

export default function BookmarkDialog({ open, onClose, onConfirm, paperTitle }: BookmarkDialogProps) {
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [saving, setSaving] = useState(false);

  const handleConfirm = async () => {
    if (!selectedProjectId) return;

    setSaving(true);
    await onConfirm(selectedProjectId);
    setSaving(false);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Bookmark Paper</DialogTitle>
          <DialogDescription>
            Choose a project to save this paper to
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 mt-4">
          <div className="p-3 bg-secondary rounded-lg">
            <p className="text-sm font-medium line-clamp-2">{paperTitle}</p>
          </div>

          <ProjectPicker
            selectedProjectId={selectedProjectId}
            onSelectProject={setSelectedProjectId}
          />

          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              onClick={handleConfirm}
              disabled={!selectedProjectId || saving}
            >
              {saving ? 'Saving...' : 'Save to Project'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
