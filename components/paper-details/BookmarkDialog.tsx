'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import ProjectPicker from '@/components/project-management/ProjectPicker';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Bookmark } from 'lucide-react';
import { trackEvent } from '@/lib/clarity';

interface BookmarkDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (projectId: string | null) => void;
  paperTitle: string;
}

export default function BookmarkDialog({ open, onClose, onConfirm, paperTitle }: BookmarkDialogProps) {
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [saving, setSaving] = useState(false);

  const handleBookmarkOnly = async () => {
    setSaving(true);
    await onConfirm(null);
    setSaving(false);
    onClose();
  };

  const handleSaveToProject = async () => {
    if (!selectedProjectId) return;

    trackEvent('paper_added_to_project');
    setSaving(true);
    await onConfirm(selectedProjectId);
    try {
      localStorage.setItem('paperswipe-last-project', selectedProjectId);
    } catch {}
    setSaving(false);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Save Paper</DialogTitle>
          <DialogDescription>
            Save to a project or bookmark for later
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 mt-4">
          <div className="p-3 bg-secondary rounded-lg">
            <p className="text-sm font-medium line-clamp-2">{paperTitle}</p>
          </div>

          <Button
            variant="outline"
            className="w-full gap-2"
            onClick={handleBookmarkOnly}
            disabled={saving}
          >
            <Bookmark className="w-4 h-4" />
            Save as Bookmark
          </Button>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-background px-2 text-muted-foreground">or save to project</span>
            </div>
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
              onClick={handleSaveToProject}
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
