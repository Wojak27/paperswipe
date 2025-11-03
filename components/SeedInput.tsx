'use client';

import { useState, useEffect } from 'react';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { extractArxivIds } from '@/lib/ids';
import { X } from 'lucide-react';

interface SeedInputProps {
  onStart: (seedIds: string[]) => void;
}

interface SeedMeta {
  id: string;
  title: string;
  authors_short: string;
}

export default function SeedInput({ onStart }: SeedInputProps) {
  const [input, setInput] = useState('');
  const [seeds, setSeeds] = useState<SeedMeta[]>([]);
  const [loading, setLoading] = useState(false);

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
          Paste up to 5 arXiv links or IDs (e.g., 2401.01234). We'll tailor your deck instantly.
        </label>
        <Textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="https://arxiv.org/abs/2401.01234&#10;2312.00011&#10;..."
          rows={4}
          className="font-mono text-sm"
        />
        <Button
          onClick={handleResolve}
          disabled={loading || input.trim().length === 0}
          variant="outline"
          className="w-full"
        >
          {loading ? 'Resolving...' : 'Add papers'}
        </Button>
      </div>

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
