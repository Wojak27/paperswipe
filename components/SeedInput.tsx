'use client';

import { useState, useEffect, useRef } from 'react';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { extractArxivIds } from '@/lib/ids';
import { X, Upload } from 'lucide-react';

interface SeedInputProps {
  onStart: (seedIds: string[]) => void;
}

interface SeedMeta {
  id: string;
  title: string;
  authors_short: string;
}

interface ExtractedTitle {
  filename: string;
  title?: string;
  error?: string;
  editable?: boolean;
}

export default function SeedInput({ onStart }: SeedInputProps) {
  const [input, setInput] = useState('');
  const [seeds, setSeeds] = useState<SeedMeta[]>([]);
  const [loading, setLoading] = useState(false);
  const [extractedTitles, setExtractedTitles] = useState<ExtractedTitle[]>([]);
  const [pdfLoading, setPdfLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleResolve = async () => {
    const ids = extractArxivIds(input).slice(0, 5);
    if (ids.length === 0) return;

    setLoading(true);
    try {
      const response = await fetch(`/api/seeds/resolve?ids=${ids.join(',')}`);
      const data = await response.json();
      setSeeds(data.items || []);
    } catch (error) {
      console.error('Error resolving seeds:', error);
    } finally {
      setLoading(false);
    }
  };

  const handlePdfUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    setPdfLoading(true);
    try {
      const formData = new FormData();
      Array.from(files).slice(0, 5).forEach(file => {
        formData.append('files', file);
      });

      const response = await fetch('/api/seeds/extract-pdf', {
        method: 'POST',
        body: formData,
      });

      const data = await response.json();

      if (data.results) {
        setExtractedTitles(data.results.map((r: any) => ({
          filename: r.filename,
          title: r.title || '',
          error: r.error,
          editable: true,
        })));
      }
    } catch (error) {
      console.error('Error extracting PDF titles:', error);
    } finally {
      setPdfLoading(false);
      // Reset file input
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleResolvePdfTitles = async () => {
    // Combine extracted titles into search text
    const titlesText = extractedTitles
      .filter(t => t.title && !t.error)
      .map(t => t.title)
      .join('\n');

    if (!titlesText) return;

    setLoading(true);
    try {
      // Use arXiv API to search for these titles
      // For now, we'll add them as text input and let user resolve manually
      setInput(prev => prev + '\n' + titlesText);
      setExtractedTitles([]);
    } catch (error) {
      console.error('Error resolving PDF titles:', error);
    } finally {
      setLoading(false);
    }
  };

  const updateExtractedTitle = (index: number, newTitle: string) => {
    setExtractedTitles(prev => prev.map((t, i) =>
      i === index ? { ...t, title: newTitle } : t
    ));
  };

  const removeExtractedTitle = (index: number) => {
    setExtractedTitles(prev => prev.filter((_, i) => i !== index));
  };

  const removeSeed = (id: string) => {
    setSeeds(prev => prev.filter(s => s.id !== id));
  };

  const handleStart = () => {
    if (seeds.length > 0) {
      onStart(seeds.map(s => s.id));
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <label className="text-sm text-muted-foreground">
          Paste up to 5 arXiv links or IDs, or upload PDFs to extract titles
        </label>
        <Textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="https://arxiv.org/abs/2401.01234&#10;2312.00011&#10;..."
          rows={4}
          className="font-mono text-sm"
        />
        <div className="flex gap-2">
          <Button
            onClick={handleResolve}
            disabled={loading || input.trim().length === 0}
            variant="outline"
            className="flex-1"
          >
            {loading ? 'Resolving...' : 'Add papers'}
          </Button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf"
            multiple
            onChange={handlePdfUpload}
            className="hidden"
          />
          <Button
            onClick={() => fileInputRef.current?.click()}
            disabled={pdfLoading}
            variant="outline"
            className="flex-1"
          >
            <Upload className="w-4 h-4 mr-2" />
            {pdfLoading ? 'Extracting...' : 'Upload PDFs'}
          </Button>
        </div>
      </div>

      {/* Extracted titles from PDFs */}
      {extractedTitles.length > 0 && (
        <div className="space-y-2">
          <label className="text-sm font-medium">Extracted titles ({extractedTitles.length}/5)</label>
          <div className="space-y-2">
            {extractedTitles.map((extracted, index) => (
              <div
                key={index}
                className="flex items-start gap-2 p-3 bg-secondary rounded-lg text-sm"
              >
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="text-xs text-muted-foreground">{extracted.filename}</div>
                  {extracted.error ? (
                    <div className="text-xs text-destructive">{extracted.error}</div>
                  ) : (
                    <input
                      type="text"
                      value={extracted.title}
                      onChange={(e) => updateExtractedTitle(index, e.target.value)}
                      className="w-full bg-background px-2 py-1 rounded text-sm"
                      placeholder="Edit title..."
                    />
                  )}
                </div>
                <button
                  onClick={() => removeExtractedTitle(index)}
                  className="p-1 hover:bg-background rounded"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
          <Button
            onClick={handleResolvePdfTitles}
            variant="outline"
            className="w-full"
          >
            Search arXiv with these titles
          </Button>
        </div>
      )}

      {seeds.length > 0 && (
        <div className="space-y-2">
          <label className="text-sm font-medium">Seed papers ({seeds.length}/5)</label>
          <div className="space-y-2">
            {seeds.map(seed => (
              <div
                key={seed.id}
                className="flex items-start gap-2 p-3 bg-secondary rounded-lg text-sm"
              >
                <div className="flex-1 min-w-0">
                  <div className="font-medium line-clamp-1">{seed.title}</div>
                  <div className="text-xs text-muted-foreground">
                    {seed.authors_short}
                  </div>
                </div>
                <button
                  onClick={() => removeSeed(seed.id)}
                  className="p-1 hover:bg-background rounded"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
          <Button
            onClick={handleStart}
            className="w-full"
            size="lg"
          >
            Start swiping with these seeds
          </Button>
        </div>
      )}
    </div>
  );
}
