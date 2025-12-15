'use client';

import { useState } from 'react';
import { ARXIV_CATEGORIES } from '@/lib/papers';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ChevronDown } from 'lucide-react';
import { Input } from '@/components/ui/input';

interface CategoryPickerProps {
  onSelect: (categories: string[]) => void;
}

// Group categories by discipline
const CATEGORY_GROUPS = [
  {
    name: 'Computer Science',
    prefix: 'cs.',
  },
  {
    name: 'Economics',
    prefix: 'econ.',
  },
  {
    name: 'Electrical Engineering',
    prefix: 'eess.',
  },
  {
    name: 'Mathematics',
    prefix: 'math.',
  },
  {
    name: 'Physics',
    prefixes: ['astro-ph.', 'cond-mat.', 'gr-qc', 'hep-', 'math-ph', 'nlin.', 'nucl-', 'physics.', 'quant-ph'],
  },
  {
    name: 'Quantitative Biology',
    prefix: 'q-bio.',
  },
  {
    name: 'Quantitative Finance',
    prefix: 'q-fin.',
  },
  {
    name: 'Statistics',
    prefix: 'stat.',
  },
];

export default function CategoryPicker({ onSelect }: CategoryPickerProps) {
  const [selected, setSelected] = useState<string[]>(['cs.AI', 'cs.LG']);
  const [searchQuery, setSearchQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);

  const toggleCategory = (catId: string) => {
    setSelected(prev => {
      if (prev.includes(catId)) {
        return prev.filter(c => c !== catId);
      } else {
        return [...prev, catId];
      }
    });
  };

  // Filter categories based on search
  const filteredCategories = searchQuery
    ? ARXIV_CATEGORIES.filter(
        (cat) =>
          cat.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          cat.id.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : ARXIV_CATEGORIES;

  // Group filtered categories
  const groupedCategories = CATEGORY_GROUPS.map((group) => {
    const prefixes: string[] = 'prefixes' in group && group.prefixes ? group.prefixes : [group.prefix];
    const categories = filteredCategories.filter((cat) =>
      prefixes.some((prefix) => cat.id.startsWith(prefix))
    );
    return { ...group, categories };
  }).filter((group) => group.categories.length > 0);

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Pick the arXiv categories you're interested in. At least one is required.
      </p>

      <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" className="w-full justify-between">
            <span>
              {selected.length === 0
                ? 'Select categories'
                : `${selected.length} ${selected.length === 1 ? 'category' : 'categories'} selected`}
            </span>
            <ChevronDown className="ml-2 h-4 w-4 opacity-50" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-[400px] max-h-[500px] overflow-y-auto">
          <div className="p-2 sticky top-0 bg-popover z-10">
            <Input
              placeholder="Search categories..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8"
            />
          </div>

          {groupedCategories.map((group, groupIndex) => (
            <div key={group.name}>
              {groupIndex > 0 && <DropdownMenuSeparator />}
              <DropdownMenuLabel>{group.name}</DropdownMenuLabel>
              {group.categories.map((cat) => (
                <DropdownMenuCheckboxItem
                  key={cat.id}
                  checked={selected.includes(cat.id)}
                  onCheckedChange={() => toggleCategory(cat.id)}
                  onSelect={(e) => e.preventDefault()}
                >
                  <span className="text-xs text-muted-foreground mr-2">{cat.id}</span>
                  {cat.name}
                </DropdownMenuCheckboxItem>
              ))}
            </div>
          ))}

          {filteredCategories.length === 0 && (
            <div className="p-4 text-center text-sm text-muted-foreground">
              No categories found
            </div>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {selected.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {selected.map((catId) => {
            const cat = ARXIV_CATEGORIES.find((c) => c.id === catId);
            return (
              <button
                key={catId}
                onClick={() => toggleCategory(catId)}
                className="px-3 py-1.5 rounded-full text-xs font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
              >
                {cat?.name} ×
              </button>
            );
          })}
        </div>
      )}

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
