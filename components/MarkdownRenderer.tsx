'use client';

import { useMemo, useCallback } from 'react';
import { marked } from 'marked';
import { cn } from '@/lib/utils';

marked.setOptions({
  gfm: true,
  breaks: true,
});

interface MarkdownRendererProps {
  content: string;
  className?: string;
  onPaperClick?: (paperId: string) => void;
}

function preprocessPaperReferences(text: string): string {
  return text.replace(
    /\[\[([^\]|]+)\|([^\]]+)\]\]/g,
    (_, title, id) =>
      `<span class="paper-ref" data-paper-id="${id}" title="${id}" style="color:#8b5cf6;font-weight:500;cursor:pointer;text-decoration:underline;text-decoration-style:dotted;text-underline-offset:2px">${title}</span>`,
  );
}

export default function MarkdownRenderer({ content, className, onPaperClick }: MarkdownRendererProps) {
  const html = useMemo(() => {
    if (!content) return '';
    const processed = preprocessPaperReferences(content);
    return marked.parse(processed, { async: false }) as string;
  }, [content]);

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.classList.contains('paper-ref')) {
        const paperId = target.getAttribute('data-paper-id');
        if (paperId && onPaperClick) {
          onPaperClick(paperId);
        }
      }
    },
    [onPaperClick],
  );

  return (
    <div
      className={cn('prose prose-sm dark:prose-invert max-w-none', className)}
      dangerouslySetInnerHTML={{ __html: html }}
      onClick={handleClick}
    />
  );
}
