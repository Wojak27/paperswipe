'use client';

import { useState } from 'react';
import { ARXIV_CATEGORIES } from '@/lib/arxiv';
import { Button } from '@/components/ui/button';

interface CategoryPickerProps {
  onSelect: (categories: string[]) => void;
}

export default function CategoryPicker({ onSelect }: CategoryPickerProps) {
  const [selected, setSelected] = useState<string[]>(['cs.AI', 'cs.LG']);

  const toggleCategory = (catId: string) => {
    setSelected(prev => {
      if (prev.includes(catId)) {
        return prev.filter(c => c !== catId);
      } else {
        return [...prev, catId];
      }
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {ARXIV_CATEGORIES.map(cat => (
          <button
            key={cat.id}
            onClick={() => toggleCategory(cat.id)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
              selected.includes(cat.id)
                ? 'bg-primary text-primary-foreground'
                : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>
      <Button
        onClick={() => onSelect(selected)}
        disabled={selected.length === 0}
        className="w-full"
        size="lg"
      >
        Start swiping ({selected.length} selected)
      </Button>
    </div>
  );
}
