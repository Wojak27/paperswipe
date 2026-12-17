'use client';

import { useCallback, useRef, useState, type DragEvent } from 'react';
import { FileText, Paperclip, X } from 'lucide-react';
import { isPDF, validatePDF, extractPdfText } from '@/lib/pdf-utils';
import { MAX_PAPERS, type AttachedPaper } from '@/lib/paper-attachments';

export function usePaperAttachments(enabled: boolean, disabled: boolean) {
  const [papers, setPapers] = useState<AttachedPaper[]>([]);
  const [reading, setReading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const picker = useRef<HTMLInputElement>(null);
  const generation = useRef(0);

  const clear = useCallback(() => {
    generation.current++;
    setPapers([]);
    setError('');
    setReading(false);
    setDragging(false);
  }, []);

  async function add(files: File[]) {
    if (!enabled || disabled || reading || !files.length) return;
    const batch = ++generation.current;
    setReading(true);
    setError('');
    const next = [...papers];
    const errors: string[] = [];
    for (const file of files) {
      if (batch !== generation.current) return;
      if (next.length >= MAX_PAPERS) {
        errors.push(`Attach up to ${MAX_PAPERS} PDFs at once.`);
        break;
      }
      try {
        const validation = validatePDF(file);
        if (!validation.valid || !(await isPDF(file))) {
          errors.push(`${file.name} — ${validation.error || 'Invalid PDF.'}`);
          continue;
        }
        const text = (await extractPdfText(file, 12)).replace(/-\s+([a-z])/g, '$1').replace(/\s+/g, ' ').trim();
        if (text.length < 60) {
          errors.push(`${file.name} — no readable text. Try an unlocked PDF with selectable text.`);
        } else if (next.some(p => p.text === text)) {
          errors.push(`${file.name} is already attached.`);
        } else {
          next.push({ name: file.name, text });
        }
      } catch {
        errors.push(`Couldn’t read ${file.name}.`);
      }
    }
    if (batch !== generation.current) return;
    setPapers(next);
    setError(errors.join(' '));
    setReading(false);
  }

  const handlers = enabled ? {
    onDragOver(e: DragEvent) {
      if (!Array.from(e.dataTransfer.types).includes('Files')) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = disabled || reading ? 'none' : 'copy';
      setDragging(!disabled && !reading);
    },
    onDragLeave(e: DragEvent) {
      if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) setDragging(false);
    },
    onDrop(e: DragEvent) {
      if (!e.dataTransfer.files.length) return;
      e.preventDefault();
      setDragging(false);
      void add(Array.from(e.dataTransfer.files));
    },
  } : {};

  const button = enabled && (
    <>
      <input ref={picker} hidden multiple type="file" accept=".pdf,application/pdf" aria-label="Choose PDF files"
        onChange={event => {
          void add(Array.from(event.target.files ?? []));
          event.target.value = '';
        }} />
      <button type="button" aria-label="Attach PDFs" title="Attach up to 5 PDFs, 50 MB each"
        disabled={disabled || reading || papers.length >= MAX_PAPERS} onClick={() => picker.current?.click()}
        className="flex size-10 shrink-0 items-center justify-center self-end rounded-md hover:bg-muted disabled:opacity-40">
        <Paperclip size={19} />
      </button>
    </>
  );

  const list = enabled && (
    <div className="max-h-24 overflow-y-auto text-xs text-muted-foreground" aria-live="polite">
      {!!papers.length && <ol className="mb-1 flex flex-wrap gap-1">
        {papers.map((paper, i) => (
          <li key={i} className="flex min-w-0 max-w-full items-center gap-1 rounded border bg-background pl-2">
            <FileText size={13} className="shrink-0" />
            <span className="max-w-40 truncate" title={paper.name}>{i+1}. {paper.name}</span>
            <button type="button" aria-label={`Remove ${paper.name}`} disabled={disabled || reading} className="p-2 hover:text-foreground"
              onClick={() => { setPapers(papers.filter((_, n) => n !== i)); setError(''); }}>
              <X size={14} />
            </button>
          </li>
        ))}
      </ol>}
      {reading && <p role="status">Reading PDFs on this device…</p>}
      {error && <p role="alert" className="break-words pb-1 text-destructive">{error}</p>}
    </div>
  );

  return { papers, clear, reading, dragging, handlers, button, list };
}
