'use client';

import { useState, useEffect } from 'react';
import { Settings } from 'lucide-react';
import { Button } from './ui/button';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from './ui/sheet';
import { Checkbox } from './ui/checkbox';
import { Tabs, TabsList, TabsTrigger } from './ui/tabs';
import { ARXIV_CATEGORIES } from '@/lib/papers';

export interface DeckSettingsType {
  sortBy: 'newest' | 'relevant';
  categories: string[];
  sources: string[];
}

interface DeckSettingsProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApply: (settings: DeckSettingsType) => void;
}

export default function DeckSettings({ open, onOpenChange, onApply }: DeckSettingsProps) {
  const [sortBy, setSortBy] = useState<'newest' | 'relevant'>('newest');
  const [selectedCategories, setSelectedCategories] = useState<string[]>(['cs.AI', 'cs.LG']);
  const [selectedSources, setSelectedSources] = useState<string[]>([]);

  // Load settings from localStorage on mount
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('deckSettings');
      if (saved) {
        try {
          const settings = JSON.parse(saved) as DeckSettingsType;
          setSortBy(settings.sortBy);
          setSelectedCategories(settings.categories);
          // Default to empty array (all sources) if not present
          setSelectedSources(settings.sources || []);
        } catch (e) {
          console.error('Error loading deck settings:', e);
        }
      }
    }
  }, []);

  const handleApply = () => {
    const settings: DeckSettingsType = {
      sortBy,
      categories: selectedCategories,
      sources: selectedSources,
    };

    // Save to localStorage
    if (typeof window !== 'undefined') {
      localStorage.setItem('deckSettings', JSON.stringify(settings));
    }

    onApply(settings);
    onOpenChange(false);
  };

  const toggleCategory = (categoryId: string) => {
    setSelectedCategories(prev =>
      prev.includes(categoryId)
        ? prev.filter(id => id !== categoryId)
        : [...prev, categoryId]
    );
  };

  const toggleSource = (source: string) => {
    setSelectedSources(prev => 
      prev.includes(source)
        ? prev.filter(s => s !== source)
        : [...prev, source]
    );
  };

  const selectAll = () => {
    setSelectedCategories(ARXIV_CATEGORIES.map(cat => cat.id));
  };

  const deselectAll = () => {
    setSelectedCategories([]);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-[400px] sm:w-[540px] overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Paper Settings</SheetTitle>
        </SheetHeader>

        <div className="mt-6 space-y-6">
          {/* Sort Section */}
          <div>
            <h3 className="text-sm font-semibold mb-3">Sort By</h3>
            <Tabs value={sortBy} onValueChange={(value) => setSortBy(value as 'newest' | 'relevant')}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="newest">Newest Papers</TabsTrigger>
                <TabsTrigger value="relevant">Most Relevant</TabsTrigger>
              </TabsList>
            </Tabs>
            <p className="text-xs text-muted-foreground mt-2">
              {sortBy === 'newest'
                ? 'Show papers sorted by publication date'
                : 'Show papers ranked by relevance based on your preferences'}
            </p>
          </div>

          {/* Sources Section */}
          <div>
            <h3 className="text-sm font-semibold mb-3">Sources</h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="source-arxiv"
                  checked={selectedSources.includes('arxiv')}
                  onCheckedChange={() => toggleSource('arxiv')}
                />
                <label
                  htmlFor="source-arxiv"
                  className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                >
                  arXiv
                </label>
              </div>
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="source-biorxiv"
                  checked={selectedSources.includes('biorxiv')}
                  onCheckedChange={() => toggleSource('biorxiv')}
                />
                <label
                  htmlFor="source-biorxiv"
                  className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                >
                  bioRxiv
                </label>
              </div>
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="source-medrxiv"
                  checked={selectedSources.includes('medrxiv')}
                  onCheckedChange={() => toggleSource('medrxiv')}
                />
                <label
                  htmlFor="source-medrxiv"
                  className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                >
                  medRxiv
                </label>
              </div>
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              Select specific sources or leave empty for all
            </p>
          </div>
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold">Categories</h3>
              <div className="flex gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={selectAll}
                  className="h-7 text-xs"
                >
                  Select All
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={deselectAll}
                  className="h-7 text-xs"
                >
                  Deselect All
                </Button>
              </div>
            </div>
            <p className="text-xs text-muted-foreground mb-3">
              Selected: {selectedCategories.length} / {ARXIV_CATEGORIES.length}
            </p>
            <div className="space-y-3">
              {ARXIV_CATEGORIES.map(category => (
                <div key={category.id} className="flex items-center space-x-2">
                  <Checkbox
                    id={category.id}
                    checked={selectedCategories.includes(category.id)}
                    onCheckedChange={() => toggleCategory(category.id)}
                  />
                  <label
                    htmlFor={category.id}
                    className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer flex-1"
                  >
                    {category.name}
                    <span className="text-xs text-muted-foreground ml-2">({category.id})</span>
                  </label>
                </div>
              ))}
            </div>
          </div>

          {/* Apply Button */}
          <div className="pt-4 border-t">
            <Button onClick={handleApply} className="w-full">
              Apply Settings
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
