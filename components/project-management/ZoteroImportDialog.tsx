'use client';

import { useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FileText, CheckCircle2, AlertCircle } from 'lucide-react';
import { parseBibTeX } from '@/lib/bibtex-parser';
import { useToast } from '@/components/ui/toast';

interface ZoteroImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  onImportComplete: () => void;
}

type ImportState = 'instructions' | 'importing' | 'results';

interface ImportResults {
  added: Array<{ id: string; title: string; doi?: string }>;
  duplicates: Array<{ title?: string; doi?: string }>;
  unresolved: Array<{ title?: string; doi?: string }>;
}

export default function ZoteroImportDialog({
  open,
  onOpenChange,
  projectId,
  onImportComplete,
}: ZoteroImportDialogProps) {
  const [state, setState] = useState<ImportState>('instructions');
  const [entryCount, setEntryCount] = useState(0);
  const [progress, setProgress] = useState({ current: 0, total: 0, title: '' });
  const [results, setResults] = useState<ImportResults | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { showToast } = useToast();

  const reset = () => {
    setState('instructions');
    setEntryCount(0);
    setProgress({ current: 0, total: 0, title: '' });
    setResults(null);
    setError(null);
  };

  const handleOpenChange = (open: boolean) => {
    if (!open) reset();
    onOpenChange(open);
  };

  const handleSelectFile = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Reset input so same file can be re-selected
    e.target.value = '';

    try {
      const content = await file.text();
      const entries = parseBibTeX(content);

      if (entries.length === 0) {
        setError('No entries found in the file. Make sure you exported as BibTeX format.');
        return;
      }

      setEntryCount(entries.length);
      setProgress({ current: 0, total: entries.length, title: '' });
      setState('importing');
      setError(null);

      const response = await fetch(`/api/projects/${projectId}/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entries }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({ error: 'Import failed' }));
        throw new Error(data.error || 'Import failed');
      }

      // Read streaming response
      const reader = response.body?.getReader();
      if (!reader) throw new Error('No response stream');

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        // Process complete lines
        const lines = buffer.split('\n');
        buffer = lines.pop() || ''; // Keep incomplete last line in buffer

        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const event = JSON.parse(line);

            if (event.type === 'progress') {
              setProgress({
                current: event.current,
                total: event.total,
                title: event.title || '',
              });
            } else if (event.type === 'done') {
              const data: ImportResults = event;
              setResults(data);
              setState('results');

              if (data.added.length > 0) {
                onImportComplete();
                showToast({
                  message: `Imported ${data.added.length} paper${data.added.length === 1 ? '' : 's'}`,
                  type: 'success',
                });
              }
            }
          } catch {
            // Skip malformed lines
          }
        }
      }
    } catch (err) {
      console.error('Import error:', err);
      setError(err instanceof Error ? err.message : 'Import failed');
      setState('instructions');
    }
  };

  const pct = progress.total > 0 ? Math.round((progress.current / progress.total) * 100) : 0;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[480px]">
        <input
          ref={fileInputRef}
          type="file"
          accept=".bib"
          onChange={handleFileChange}
          className="hidden"
        />

        {state === 'instructions' && (
          <>
            <DialogHeader>
              <DialogTitle>Import from Zotero</DialogTitle>
              <DialogDescription>
                Import papers from a Zotero collection into this project.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 py-2">
              <p className="text-sm text-muted-foreground">
                To export your collection from Zotero:
              </p>
              <ol className="text-sm space-y-2 list-decimal list-inside text-muted-foreground">
                <li>In Zotero, right-click your collection in the left sidebar</li>
                <li>Select <span className="font-medium text-foreground">Export Collection...</span></li>
                <li>Choose <span className="font-medium text-foreground">BibTeX</span> as the format</li>
                <li>Click OK and save the <code className="text-xs bg-muted px-1 py-0.5 rounded">.bib</code> file</li>
              </ol>
              <p className="text-xs text-muted-foreground">
                Papers will be matched by DOI or title against OpenAlex. Papers already in this project will be skipped.
              </p>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-md bg-destructive/10 p-3 text-sm text-destructive">
                <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
                {error}
              </div>
            )}

            <DialogFooter>
              <Button variant="ghost" onClick={() => handleOpenChange(false)}>
                Cancel
              </Button>
              <Button onClick={handleSelectFile}>
                <FileText className="h-4 w-4 mr-2" />
                Select File
              </Button>
            </DialogFooter>
          </>
        )}

        {state === 'importing' && (
          <>
            <DialogHeader>
              <DialogTitle>Importing papers...</DialogTitle>
              <DialogDescription>
                Resolving {entryCount} {entryCount === 1 ? 'entry' : 'entries'} against OpenAlex.
              </DialogDescription>
            </DialogHeader>

            <div className="py-4 space-y-3">
              {/* Progress bar */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">
                    {progress.current} of {progress.total}
                  </span>
                  <span className="font-medium tabular-nums">{pct}%</span>
                </div>
                <div className="h-2 w-full bg-muted rounded-full overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-full transition-all duration-300 ease-out"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>

              {/* Current entry being processed */}
              {progress.title && (
                <p className="text-xs text-muted-foreground truncate">
                  {progress.title}
                </p>
              )}
            </div>
          </>
        )}

        {state === 'results' && results && (
          <>
            <DialogHeader>
              <DialogTitle>Import complete</DialogTitle>
            </DialogHeader>

            <div className="space-y-3 py-2">
              {results.added.length > 0 && (
                <div className="flex items-start gap-2 text-sm">
                  <CheckCircle2 className="h-4 w-4 mt-0.5 text-green-500 flex-shrink-0" />
                  <span>
                    <span className="font-medium">{results.added.length}</span> paper{results.added.length === 1 ? '' : 's'} added
                  </span>
                </div>
              )}

              {results.duplicates.length > 0 && (
                <div className="flex items-start gap-2 text-sm text-muted-foreground">
                  <FileText className="h-4 w-4 mt-0.5 flex-shrink-0" />
                  <span>
                    <span className="font-medium">{results.duplicates.length}</span> already in project (skipped)
                  </span>
                </div>
              )}

              {results.unresolved.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-start gap-2 text-sm text-amber-600 dark:text-amber-400">
                    <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
                    <span>
                      <span className="font-medium">{results.unresolved.length}</span> could not be found on OpenAlex
                    </span>
                  </div>
                  <div className="max-h-32 overflow-y-auto rounded-md bg-muted p-2 space-y-1">
                    {results.unresolved.map((item, i) => (
                      <p key={i} className="text-xs text-muted-foreground truncate">
                        {item.title || item.doi || 'Unknown entry'}
                      </p>
                    ))}
                  </div>
                </div>
              )}

              {results.added.length === 0 && results.duplicates.length === 0 && results.unresolved.length === 0 && (
                <p className="text-sm text-muted-foreground">No papers were found in the file.</p>
              )}
            </div>

            <DialogFooter>
              <Button onClick={() => handleOpenChange(false)}>
                Done
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
