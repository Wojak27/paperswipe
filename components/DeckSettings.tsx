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
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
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


  const deselectAll = () => {
    setSelectedCategories([]);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-[400px] sm:w-[540px] overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Paper Settings</SheetTitle>
        </SheetHeader>

      </SheetContent>
    </Sheet>
  );
}
