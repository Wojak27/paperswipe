"use client";

import React, { useState, useRef, useEffect, KeyboardEvent, forwardRef, useImperativeHandle } from "react";
import { Search, X, Loader2, Sparkles, User, Hash, Tag } from "lucide-react";
import { useRouter } from "next/navigation";
import { useDebounce } from "@/lib/hooks/use-debounce"; // Assuming this exists or I'll implement it inline

// Types for our tags
export type SearchTag = {
  id: string;
  label: string;
  type: "author" | "topic" | "keyword" | "work";
};

type Suggestion = {
  id: string;
  label: string;
  type: "author" | "topic" | "keyword" | "work";
  hint?: string;
  stats?: string;
};

export interface SmartSearchInputHandle {
    addTag: (tag: SearchTag) => void;
    focus: () => void;
}

interface SmartSearchInputProps {
  initialTags?: SearchTag[];
  onSearch?: (tags: SearchTag[]) => void;
  placeholder?: string;
  className?: string;
  variant?: "hero" | "compact"; // Hero for landing, compact for sidebar
  autoFocus?: boolean;
}

const SmartSearchInput = forwardRef<SmartSearchInputHandle, SmartSearchInputProps>(({
  initialTags = [],
  onSearch,
  placeholder = "Search topics (e.g., 'Neuroscience'), authors...",
  className = "",
  variant = "hero",
  autoFocus = false,
}, ref) => {
  const router = useRouter();
  const [inputValue, setInputValue] = useState("");
  const [tags, setTags] = useState<SearchTag[]>(initialTags);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Expose methods to parent
  useImperativeHandle(ref, () => ({
    addTag: (tag: SearchTag) => {
        addTag(tag);
    },
    focus: () => {
        inputRef.current?.focus();
    }
  }));

  // Debounce input for API calls
  const [debouncedInput, setDebouncedInput] = useState(inputValue);
  useEffect(() => {
    const handler = setTimeout(() => {
        setDebouncedInput(inputValue);
    }, 300);
    return () => clearTimeout(handler);
  }, [inputValue]);

  // Fetch suggestions
  useEffect(() => {
    if (!debouncedInput || debouncedInput.length < 2) {
      setSuggestions([]);
      return;
    }

    const fetchSuggestions = async () => {
      setIsLoading(true);
      try {
        const res = await fetch(`/api/search/autocomplete?q=${encodeURIComponent(debouncedInput)}`);
        if (res.ok) {
          const data = await res.json();
          setSuggestions(data.suggestions || []);
        }
      } catch (error) {
        console.error("Error fetching suggestions:", error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchSuggestions();
  }, [debouncedInput]);

  // Handle outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node) &&
        !inputRef.current?.contains(event.target as Node)
      ) {
        setShowSuggestions(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const addTag = (tag: SearchTag) => {
    // Avoid duplicates
    if (!tags.some((t) => t.id === tag.id && t.type === tag.type)) {
      const newTags = [...tags, tag];
      setTags(newTags);
    }
    setInputValue("");
    setSuggestions([]);
    setShowSuggestions(false);
    setSelectedIndex(-1);
    inputRef.current?.focus();
  };

  const removeTag = (indexToRemove: number) => {
    const newTags = tags.filter((_, index) => index !== indexToRemove);
    setTags(newTags);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    // Delete tag on backspace if input is empty
    if (e.key === "Backspace" && inputValue === "" && tags.length > 0) {
        removeTag(tags.length - 1);
        return;
    }

    // Navigation
    if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex(prev => (prev < suggestions.length - 1 ? prev + 1 : prev));
    } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex(prev => (prev > -1 ? prev - 1 : -1));
    } else if (e.key === "Enter") {
        e.preventDefault();
        if (selectedIndex >= 0 && suggestions[selectedIndex]) {
            addTag(suggestions[selectedIndex]);
        } else if (inputValue.trim()) {
            // Add as keyword tag
            addTag({
                id: `keyword-${Date.now()}`,
                label: inputValue.trim(),
                type: "keyword"
            });
        } else if (tags.length > 0) {
            // Submit search
            handleSubmit();
        }
    } else if (e.key === "Escape") {
        setShowSuggestions(false);
    }
  };

  const handleSubmit = () => {
    if (onSearch) {
        onSearch(tags);
    } else {
        // Default navigation behavior
        // Serialize tags to URL params
        if (tags.length === 0 && !inputValue) return;

        // If there's pending input, treat it as a keyword
        const finalTags = [...tags];
        if (inputValue.trim()) {
            finalTags.push({
                id: `keyword-${Date.now()}`,
                label: inputValue.trim(),
                type: "keyword"
            });
        }

        const filters = {
            authors: finalTags.filter(t => t.type === 'author').map(t => t.id),
            topics: finalTags.filter(t => t.type === 'topic').map(t => t.id),
            works: finalTags.filter(t => t.type === 'work').map(t => t.id),
            keywords: finalTags.filter(t => t.type === 'keyword').map(t => t.label)
        };
        
        const params = new URLSearchParams();
        if (filters.authors.length) params.set('authors', filters.authors.join(','));
        if (filters.topics.length) params.set('topics', filters.topics.join(','));
        if (filters.works.length) params.set('works', filters.works.join(','));
        if (filters.keywords.length) params.set('keywords', filters.keywords.join(','));
        
        // Default to relevant if searching by work, otherwise new
        const defaultMode = filters.works.length > 0 ? 'relevant' : 'new';
        params.set('mode', defaultMode); 

        router.push(`/deck?${params.toString()}`);
    }
  };

  // Render helpers
  const getIcon = (type: string) => {
    switch (type) {
        case 'author': return <User className="w-3 h-3 sm:w-4 sm:h-4" />;
        case 'topic': return <Hash className="w-3 h-3 sm:w-4 sm:h-4" />;
        default: return <Search className="w-3 h-3 sm:w-4 sm:h-4" />;
    }
  };

  const getColor = (type: string) => {
      switch (type) {
          case 'author': return 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300 border-blue-200 dark:border-blue-800';
          case 'topic': return 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300 border-purple-200 dark:border-purple-800';
          default: return 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300 border-gray-200 dark:border-gray-700';
      }
  };

  const isHero = variant === "hero";

  return (
    <div className={`relative w-full ${className}`}>
        {/* Input Container */}
        <div 
          className={`
            flex flex-wrap items-center gap-2 p-2 w-full transition-all duration-300 ease-out border
            ${isHero 
                ? 'bg-white dark:bg-gray-900 rounded-2xl shadow-xl border-gray-200 dark:border-gray-700 min-h-[64px]' 
                : 'bg-white dark:bg-gray-900 rounded-xl shadow-sm border-gray-200 dark:border-gray-700 min-h-[48px]'
            }
            focus-within:ring-2 focus-within:ring-blue-500/20 focus-within:border-blue-500/50
          `}
          onClick={() => inputRef.current?.focus()}
        >
            {/* Search Icon (Hero only) */}
            {isHero && (
                <div className="pl-2 hidden sm:block">
                     <Sparkles className="w-5 h-5 text-gray-400" />
                </div>
            )}

            {/* Tags */}
            {tags.map((tag, index) => (
                <span 
                    key={tag.id}
                    className={`
                        flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm font-medium border animate-fadeIn
                        ${getColor(tag.type)}
                    `}
                >
                    {getIcon(tag.type)}
                    {tag.label}
                    <button 
                        onClick={(e) => { e.stopPropagation(); removeTag(index); }}
                        className="hover:bg-black/10 dark:hover:bg-white/10 rounded-full p-0.5 transition-colors"
                    >
                        <X className="w-3 h-3" />
                    </button>
                </span>
            ))}

            {/* Input */}
            <input
                ref={inputRef}
                type="text"
                value={inputValue}
                onChange={(e) => {
                    setInputValue(e.target.value);
                    setShowSuggestions(true);
                    setSelectedIndex(-1);
                }}
                onFocus={() => setShowSuggestions(true)}
                onKeyDown={handleKeyDown}
                placeholder={tags.length === 0 ? placeholder : ""}
                className={`
                    flex-1 bg-transparent border-none outline-none min-w-[120px] 
                    text-gray-900 dark:text-gray-100 placeholder-gray-400 
                    ${isHero ? 'text-lg h-10' : 'text-sm h-8'}
                `}
                autoFocus={autoFocus}
            />

            {/* Submit Button */}
            <button
                onClick={(e) => { e.stopPropagation(); handleSubmit(); }}
                className={`
                    flex-shrink-0 flex items-center justify-center transition-all duration-200
                    ${isHero 
                        ? 'w-12 h-12 rounded-xl bg-gradient-to-br from-blue-600 to-purple-600 text-white shadow-lg hover:shadow-xl hover:scale-105'
                        : 'w-8 h-8 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-700'
                    }
                `}
            >
                {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Search className={isHero ? "w-5 h-5" : "w-4 h-4"} />}
            </button>
        </div>

        {/* Suggestions Dropdown */}
        {showSuggestions && (inputValue.length >= 2 || suggestions.length > 0) && (
            <div 
                ref={dropdownRef}
                className="absolute top-full left-0 right-0 mt-2 bg-white dark:bg-gray-900 rounded-xl shadow-2xl border border-gray-200 dark:border-gray-700 overflow-hidden z-50 animate-in fade-in zoom-in-95 duration-200"
            >
                {isLoading ? (
                    <div className="p-4 text-center text-gray-500 text-sm flex items-center justify-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Searching OpenAlex...
                    </div>
                ) : suggestions.length > 0 ? (
                    <div className="py-2 max-h-[300px] overflow-y-auto">
                        <div className="px-3 py-1.5 text-xs font-semibold text-gray-400 uppercase tracking-wider">
                            Suggestions
                        </div>
                        {suggestions.map((suggestion, index) => (
                            <button
                                key={suggestion.id}
                                onClick={() => addTag(suggestion)}
                                className={`
                                    w-full text-left px-4 py-2.5 flex items-start gap-3 transition-colors
                                    ${index === selectedIndex ? 'bg-blue-50 dark:bg-blue-900/20' : 'hover:bg-gray-50 dark:hover:bg-gray-800'}
                                `}
                            >
                                <div className={`mt-0.5 p-1.5 rounded-lg ${
                                    suggestion.type === 'author' ? 'bg-blue-100 text-blue-600' : 
                                    suggestion.type === 'topic' ? 'bg-purple-100 text-purple-600' : 'bg-gray-100 text-gray-600'
                                }`}>
                                    {getIcon(suggestion.type)}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2">
                                        <span className="font-medium text-gray-900 dark:text-gray-100 truncate">
                                            {suggestion.label}
                                        </span>
                                        {suggestion.stats && (
                                            <span className="text-xs text-gray-400 flex-shrink-0">
                                                {suggestion.stats}
                                            </span>
                                        )}
                                    </div>
                                    {suggestion.hint && (
                                        <p className="text-xs text-gray-500 truncate mt-0.5">
                                            {suggestion.hint}
                                        </p>
                                    )}
                                </div>
                            </button>
                        ))}
                    </div>
                ) : inputValue.length >= 2 ? (
                    <button
                        onClick={() => addTag({ id: `keyword-${Date.now()}`, label: inputValue.trim(), type: 'keyword' })}
                        className="w-full text-left px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-800 flex items-center gap-3"
                    >
                        <div className="p-1.5 rounded-lg bg-gray-100 text-gray-600">
                            <Tag className="w-4 h-4" />
                        </div>
                        <span className="text-gray-600 dark:text-gray-300">
                            Search for keyword <strong>"{inputValue}"</strong>
                        </span>
                    </button>
                ) : null}
            </div>
        )}
    </div>
  );
});

SmartSearchInput.displayName = "SmartSearchInput";

export default SmartSearchInput;
