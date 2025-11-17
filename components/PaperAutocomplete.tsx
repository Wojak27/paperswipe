'use client';

import { useState, useEffect, useRef } from 'react';
import { Search, Loader2 } from 'lucide-react';

interface Paper {
  id: string;
  title: string;
  authors?: string[];
  published?: string;
  source?: string;
}

interface PaperAutocompleteProps {
  value: string;
  onSelect: (paperId: string, paperTitle: string) => void;
  placeholder?: string;
}

export default function PaperAutocomplete({
  value,
  onSelect,
  placeholder = 'Search for a paper by title or arXiv ID...'
}: PaperAutocompleteProps) {
  const [query, setQuery] = useState(value);
  const [suggestions, setSuggestions] = useState<Paper[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const debounceTimer = useRef<NodeJS.Timeout>();
  const wrapperRef = useRef<HTMLDivElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setShowDropdown(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  async function searchPapers(searchQuery: string) {
    if (searchQuery.length < 3) {
      setSuggestions([]);
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch(`/api/search/papers?q=${encodeURIComponent(searchQuery)}`);
      const data = await response.json();

      setSuggestions(data.papers || []);
      setShowDropdown(true);
    } catch (error) {
      console.error('Paper search error:', error);
      setSuggestions([]);
    } finally {
      setIsLoading(false);
    }
  }

  function handleInputChange(newQuery: string) {
    setQuery(newQuery);

    // Debounce the search
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
    }

    debounceTimer.current = setTimeout(() => {
      searchPapers(newQuery);
    }, 300);
  }

  function handleSelectPaper(paper: Paper) {
    setQuery(`${paper.id} - ${paper.title}`);
    onSelect(paper.id, paper.title);
    setShowDropdown(false);
    setSuggestions([]);
  }

  return (
    <div ref={wrapperRef} className="relative">
      <div className="relative">
        <input
          type="text"
          value={query}
          onChange={(e) => handleInputChange(e.target.value)}
          onFocus={() => {
            if (suggestions.length > 0) setShowDropdown(true);
          }}
          placeholder={placeholder}
          className="w-full px-3 py-2 pl-10 border border-border rounded-md bg-background"
        />
        <div className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
          {isLoading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Search className="w-4 h-4" />
          )}
        </div>
      </div>

      {showDropdown && suggestions.length > 0 && (
        <div className="absolute z-50 w-full mt-1 bg-card border border-border rounded-md shadow-lg max-h-60 overflow-y-auto">
          {suggestions.map((paper) => (
            <button
              key={paper.id}
              onClick={() => handleSelectPaper(paper)}
              className="w-full px-4 py-3 text-left hover:bg-muted transition-colors border-b border-border last:border-0"
            >
              <div className="flex items-start gap-2">
                <span className="font-mono text-xs bg-muted px-2 py-0.5 rounded mt-0.5 shrink-0">
                  {paper.id}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="font-medium line-clamp-2 text-sm">{paper.title}</div>
                  {paper.authors && paper.authors.length > 0 && (
                    <div className="text-xs text-muted-foreground mt-1 line-clamp-1">
                      {paper.authors.slice(0, 3).join(', ')}
                      {paper.authors.length > 3 && ' et al.'}
                    </div>
                  )}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      <p className="text-xs text-muted-foreground mt-1">
        Search by paper title or arXiv ID (e.g., 2103.00020)
      </p>
    </div>
  );
}
