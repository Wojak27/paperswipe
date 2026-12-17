'use client';

import { useState, useEffect, useRef } from 'react';
import { Search, Loader2 } from 'lucide-react';
import { searchAuthors as searchS2Authors, S2RateLimitError } from '@/lib/semantic-scholar';

interface Author {
  id: string;
  name: string;
  paperCount?: number;
  citationCount?: number;
}

interface AuthorAutocompleteProps {
  value: string;
  onChange: (name: string, authorId?: string) => void;
  placeholder?: string;
}

export default function AuthorAutocomplete({
  value,
  onChange,
  placeholder = 'Search for an author...'
}: AuthorAutocompleteProps) {
  const [query, setQuery] = useState(value);
  const [suggestions, setSuggestions] = useState<Author[]>([]);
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

  // Update query when value prop changes
  useEffect(() => {
    setQuery(value);
  }, [value]);

  async function searchAuthors(searchQuery: string) {
    if (searchQuery.length < 2) {
      setSuggestions([]);
      return;
    }

    setIsLoading(true);

    try {
      const authors = await searchS2Authors(searchQuery, 10);
      setSuggestions(authors.map(a => ({
        id: a.authorId,
        name: a.name,
        paperCount: a.paperCount,
        citationCount: a.citationCount,
      })));
      setShowDropdown(true);
    } catch (error) {
      if (!(error instanceof S2RateLimitError)) {
        console.error('Author search error:', error);
      }
      setSuggestions([]);
    } finally {
      setIsLoading(false);
    }
  }

  function handleInputChange(newQuery: string) {
    setQuery(newQuery);
    onChange(newQuery);

    // Debounce the search
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
    }

    debounceTimer.current = setTimeout(() => {
      searchAuthors(newQuery);
    }, 300);
  }

  function handleSelectAuthor(author: Author) {
    setQuery(author.name);
    onChange(author.name, author.id);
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
          {suggestions.map((author) => (
            <button
              key={author.id}
              onClick={() => handleSelectAuthor(author)}
              className="w-full px-4 py-3 text-left hover:bg-muted transition-colors border-b border-border last:border-0"
            >
              <div className="font-medium">{author.name}</div>
              {(author.paperCount || author.citationCount) && (
                <div className="text-xs text-muted-foreground mt-1">
                  {author.paperCount && `${author.paperCount.toLocaleString()} papers`}
                  {author.paperCount && author.citationCount && ' • '}
                  {author.citationCount && `${author.citationCount.toLocaleString()} citations`}
                </div>
              )}
            </button>
          ))}
        </div>
      )}

      <p className="text-xs text-muted-foreground mt-1">
        Start typing to search for authors
      </p>
    </div>
  );
}
