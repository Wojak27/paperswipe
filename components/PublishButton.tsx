'use client';

import { useState } from 'react';
import { Button } from './ui/button';
import { Globe, BookOpen } from 'lucide-react';
import PublishReadingListDialog from './PublishReadingListDialog';
import { useToast } from './ui/toast';

interface PublishButtonProps {
  projectId: string;
  projectName: string;
  isPublic: boolean;
  slug: string | null;
}

export default function PublishButton({
  projectId,
  projectName,
  isPublic: initialIsPublic,
  slug: initialSlug,
}: PublishButtonProps) {
  const [showDialog, setShowDialog] = useState(false);
  const [isPublic, setIsPublic] = useState(initialIsPublic);
  const [slug, setSlug] = useState(initialSlug);
  const { showToast } = useToast();

  const handlePublishChange = async (newIsPublic: boolean, readingListName?: string) => {
    try {
      const response = await fetch(`/api/projects/${projectId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          is_public: newIsPublic,
          reading_list_name: readingListName,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error);
      }

      const { project } = await response.json();
      setIsPublic(project.is_public);
      setSlug(project.slug);

      showToast({
        message: newIsPublic
          ? 'Reading list published successfully!'
          : 'Reading list unpublished',
        type: 'success',
      });
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to update';
      showToast({
        message: errorMessage,
        type: 'error',
      });
      throw error;
    }
  };

  return (
    <>
      <Button
        variant={isPublic ? 'default' : 'outline'}
        size="sm"
        onClick={() => setShowDialog(true)}
      >
        {isPublic ? (
          <>
            <Globe className="w-4 h-4 mr-2" />
            Public
          </>
        ) : (
          <>
            <BookOpen className="w-4 h-4 mr-2" />
            Publish as Reading List
          </>
        )}
      </Button>

      <PublishReadingListDialog
        open={showDialog}
        onClose={() => setShowDialog(false)}
        projectId={projectId}
        projectName={projectName}
        isPublic={isPublic}
        slug={slug}
        onPublishChange={handlePublishChange}
      />
    </>
  );
}
