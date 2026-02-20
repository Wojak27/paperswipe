'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Globe, Lock, AlertTriangle, Copy, Check, ExternalLink } from 'lucide-react';
import Link from 'next/link';

interface PublishReadingListDialogProps {
  open: boolean;
  onClose: () => void;
  projectId: string;
  projectName: string;
  isPublic: boolean;
  slug: string | null;
  onPublishChange: (isPublic: boolean, readingListName?: string) => Promise<void>;
}

export default function PublishReadingListDialog({
  open,
  onClose,
  projectName,
  isPublic,
  slug,
  onPublishChange,
}: PublishReadingListDialogProps) {
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [readingListName, setReadingListName] = useState(projectName);

  // Reset the name when dialog opens or project name changes
  useEffect(() => {
    if (open && !isPublic) {
      setReadingListName(projectName);
    }
  }, [open, projectName, isPublic]);

  const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const publicUrl = slug ? `${baseUrl}/reading-list/${slug}` : null;

  const handlePublish = async () => {
    setLoading(true);
    try {
      await onPublishChange(true, readingListName);
    } finally {
      setLoading(false);
    }
  };

  const handleUnpublish = async () => {
    setLoading(true);
    try {
      await onPublishChange(false);
      onClose();
    } finally {
      setLoading(false);
    }
  };

  const handleCopyLink = async () => {
    if (publicUrl) {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {isPublic ? 'Manage Reading List' : 'Publish as Reading List'}
          </DialogTitle>
          <DialogDescription>
            {isPublic
              ? 'Your reading list is currently public'
              : 'Share your paper collection with others'
            }
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 mt-4">
          {!isPublic ? (
            <>
              <div className="space-y-2">
                <Label htmlFor="reading-list-name">Reading List Name</Label>
                <Input
                  id="reading-list-name"
                  value={readingListName}
                  onChange={(e) => setReadingListName(e.target.value)}
                  placeholder="Enter a name for your reading list"
                />
                <p className="text-xs text-muted-foreground">
                  This name will be displayed on your public reading list
                </p>
              </div>

              <div className="p-4 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
                  <div className="text-sm">
                    <p className="font-medium text-yellow-800 dark:text-yellow-200 mb-1">
                      Before you publish:
                    </p>
                    <ul className="text-yellow-700 dark:text-yellow-300 space-y-1 list-disc list-inside">
                      <li>Your reading list will be publicly visible</li>
                      <li>Any changes you make will be reflected immediately</li>
                      <li>Others can fork your list to their own projects</li>
                    </ul>
                  </div>
                </div>
              </div>

              <div className="flex gap-2 justify-end">
                <Button variant="outline" onClick={onClose}>
                  Cancel
                </Button>
                <Button
                  onClick={handlePublish}
                  disabled={loading || !readingListName.trim()}
                >
                  <Globe className="w-4 h-4 mr-2" />
                  {loading ? 'Publishing...' : 'Publish Reading List'}
                </Button>
              </div>
            </>
          ) : (
            <>
              <div className="p-3 bg-secondary rounded-lg min-w-0 overflow-hidden">
                <p className="text-sm font-medium truncate">{projectName}</p>
              </div>

              {publicUrl && (
                <div className="p-3 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg overflow-hidden">
                  <p className="text-xs text-muted-foreground mb-2">Public URL:</p>
                  <div className="flex items-center gap-2 min-w-0">
                    <code className="text-xs bg-background p-2 rounded flex-1 min-w-0 overflow-hidden text-ellipsis whitespace-nowrap block">
                      {publicUrl}
                    </code>
                    <Button size="sm" variant="outline" onClick={handleCopyLink} className="flex-shrink-0">
                      {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    </Button>
                    <Link href={publicUrl} target="_blank" className="flex-shrink-0">
                      <Button size="sm" variant="outline">
                        <ExternalLink className="w-4 h-4" />
                      </Button>
                    </Link>
                  </div>
                </div>
              )}

              <div className="flex gap-2 justify-end">
                <Button variant="outline" onClick={onClose}>
                  Close
                </Button>
                <Button
                  variant="destructive"
                  onClick={handleUnpublish}
                  disabled={loading}
                >
                  <Lock className="w-4 h-4 mr-2" />
                  {loading ? 'Unpublishing...' : 'Unpublish Reading List'}
                </Button>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
