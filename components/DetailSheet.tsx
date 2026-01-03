'use client';

import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { DBPaper } from '@/lib/papers';
import { timeAgo } from '@/lib/time';
import { ExternalLink } from 'lucide-react';

interface DetailSheetProps {
  paper: DBPaper;
  open: boolean;
  onClose: () => void;
}

export default function DetailSheet({ paper, open, onClose }: DetailSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onClose}>
      <SheetContent side="bottom">
        <SheetHeader>
          <SheetTitle className="text-left">{paper.title}</SheetTitle>
        </SheetHeader>

        <div className="mt-4 space-y-4">
          {/* Authors */}
          <div>
            <h3 className="text-sm font-medium mb-1">Authors</h3>
            <p className="text-sm text-muted-foreground">
              {paper.authorships.map(authorship => authorship.author.display_name).join(', ')}
            </p>
          </div>

          {/* Categories */}
          <div>
            <h3 className="text-sm font-medium mb-1">Categories</h3>
            <div className="flex flex-wrap gap-2">
              {paper.topics.map(topic => (
                <span
                  key={topic.id}
                  className="px-2 py-1 bg-secondary text-secondary-foreground text-xs rounded-full"
                >
                  {topic.display_name}
                </span>
              ))}
            </div>
          </div>

          {/* Published */}
          <div>
            <h3 className="text-sm font-medium mb-1">Published</h3>
            <p className="text-sm text-muted-foreground">
              {timeAgo(paper.publication_date)} • v{paper.publication_year}
            </p>
          </div>

          {/* Links */}
          <div className="flex gap-2">
            <Button
              asChild
              variant="default"
              className="flex-1"
            >
              <a href={paper.best_oa_location?.pdf_url || ''} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="w-4 h-4 mr-2" />
                Open PDF
              </a>
            </Button>
            <Button
              asChild
              variant="outline"
              className="flex-1"
            >
              <a href={paper.primary_location?.landing_page_url || ''} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="w-4 h-4 mr-2" />
                Abstract
              </a>
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
