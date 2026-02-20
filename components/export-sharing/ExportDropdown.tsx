'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Download, FileText, Loader2 } from 'lucide-react';
import { trackEvent } from '@/lib/clarity';

interface ExportDropdownProps {
  projectId: string;
  /** If true, uses the public reading list export endpoint */
  isPublic?: boolean;
  /** Required if isPublic is true */
  slug?: string;
  variant?: 'default' | 'outline' | 'ghost';
  size?: 'default' | 'sm' | 'lg' | 'icon';
}

export default function ExportDropdown({
  projectId,
  isPublic = false,
  slug,
  variant = 'outline',
  size = 'sm',
}: ExportDropdownProps) {
  const [loading, setLoading] = useState<'bibtex' | 'ris' | null>(null);

  const handleExport = async (format: 'bibtex' | 'ris') => {
    trackEvent('export_started');
    setLoading(format);
    try {
      let url: string;
      if (isPublic && slug) {
        url = `/api/reading-list/${slug}/export?format=${format}`;
      } else {
        url = `/api/projects/${projectId}/export?format=${format}`;
      }

      const response = await fetch(url);

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Export failed');
      }

      // Get filename from Content-Disposition header
      const contentDisposition = response.headers.get('Content-Disposition');
      let filename = `papers.${format === 'bibtex' ? 'bib' : 'ris'}`;
      if (contentDisposition) {
        const match = contentDisposition.match(/filename="(.+)"/);
        if (match) filename = match[1];
      }

      // Download the file
      const blob = await response.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(downloadUrl);
      document.body.removeChild(a);
    } catch (error) {
      console.error('Export error:', error);
      alert(error instanceof Error ? error.message : 'Export failed');
    } finally {
      setLoading(null);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant={variant} size={size}>
          {loading ? (
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
          ) : (
            <Download className="w-4 h-4 mr-2" />
          )}
          Export
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem
          onClick={() => handleExport('bibtex')}
          disabled={loading !== null}
        >
          <FileText className="w-4 h-4 mr-2" />
          BibTeX (.bib)
          <span className="ml-2 text-xs text-muted-foreground">Zotero</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => handleExport('ris')}
          disabled={loading !== null}
        >
          <FileText className="w-4 h-4 mr-2" />
          RIS (.ris)
          <span className="ml-2 text-xs text-muted-foreground">Mendeley</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
