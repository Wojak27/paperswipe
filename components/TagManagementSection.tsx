'use client';

import { useState } from 'react';
import { Button } from './ui/button';
import { Tag as TagIcon } from 'lucide-react';
import TagSettings from './TagSettings';

export default function TagManagementSection() {
  const [showTagSettings, setShowTagSettings] = useState(false);

  return (
    <>
      <div className="p-6 bg-card border border-border rounded-lg">
        <h2 className="text-xl font-semibold mb-2">Tags</h2>
        <p className="text-sm text-muted-foreground mb-4">
          Manage your custom tags and configure default tags for organizing papers.
        </p>
        <Button onClick={() => setShowTagSettings(true)} variant="outline">
          <TagIcon className="h-4 w-4 mr-2" />
          Manage Tags
        </Button>
      </div>

      <TagSettings open={showTagSettings} onOpenChange={setShowTagSettings} />
    </>
  );
}
