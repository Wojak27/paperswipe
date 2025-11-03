'use client';

import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import PdfFirstPageCanvas from './PdfFirstPageCanvas';
import { ArxivPaper } from '@/lib/arxiv';
import { timeAgo } from '@/lib/time';
import { ExternalLink } from 'lucide-react';

interface DetailSheetProps {
  paper: ArxivPaper;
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
              {paper.authors.join(', ')}
            </p>
          </div>

          {/* Categories */}
          <div>
            <h3 className="text-sm font-medium mb-1">Categories</h3>
            <div className="flex flex-wrap gap-2">
              {paper.categories.map(cat => (
                <span
                  key={cat}
                  className="px-2 py-1 bg-secondary text-secondary-foreground text-xs rounded-full"
                >
                  {cat}
                </span>
              ))}
            </div>
          </div>

          {/* Published */}
          <div>
            <h3 className="text-sm font-medium mb-1">Published</h3>
            <p className="text-sm text-muted-foreground">
              {timeAgo(paper.published_at)} • v{paper.version}
            </p>
          </div>

          {/* Abstract */}
          <div>
            <h3 className="text-sm font-medium mb-1">Abstract</h3>
            <p className="text-sm text-muted-foreground">
              {paper.abstract}
            </p>
          </div>

          {/* Links */}
          <div className="flex gap-2">
            <Button
              asChild
              variant="default"
              className="flex-1"
            >
              <a href={paper.pdf_url} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="w-4 h-4 mr-2" />
                Open PDF
              </a>
            </Button>
            <Button
              asChild
              variant="outline"
              className="flex-1"
            >
              <a href={paper.abs_url} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="w-4 h-4 mr-2" />
                Abstract
              </a>
            </Button>
          </div>

          {/* Preview */}
          <PdfFirstPageCanvas pdfUrl={paper.pdf_url} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
