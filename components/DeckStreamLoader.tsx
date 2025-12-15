'use client';

import { useState, useEffect } from 'react';
import Deck from './Deck';
import { ArxivPaper } from '@/lib/papers';
import { Sparkles } from 'lucide-react';

interface DeckStreamLoaderProps {
  queries: string[];
}

export default function DeckStreamLoader({ queries }: DeckStreamLoaderProps) {
  const [papers, setPapers] = useState<ArxivPaper[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadedQueries, setLoadedQueries] = useState(0);

  useEffect(() => {
    let mounted = true;

    const fetchPapersStreaming = async () => {
      const allPapers: ArxivPaper[] = [];
      const seenIds = new Set<string>();

      // Fetch queries one by one
      for (let i = 0; i < queries.length; i++) {
        if (!mounted) break;

        const query = queries[i];

        try {
          const response = await fetch('/api/search', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              query,
              maxResults: 5, // 5 papers per query
            }),
          });

          if (!response.ok) {
            console.error(`Failed to fetch papers for query "${query}"`);
            continue;
          }

          const data = await response.json();
          const newPapers = data.papers || [];

          // Deduplicate and add new papers
          const uniqueNewPapers = newPapers.filter((p: ArxivPaper) => {
            if (seenIds.has(p.id)) return false;
            seenIds.add(p.id);
            return true;
          });

          if (uniqueNewPapers.length > 0) {
            allPapers.push(...uniqueNewPapers);

            if (mounted) {
              setPapers([...allPapers]);
              setLoadedQueries(i + 1);

              // Show deck after first query completes
              if (i === 0) {
                setIsLoading(false);
              }
            }
          }
        } catch (error) {
          console.error(`Error fetching papers for query "${query}":`, error);
        }
      }

      if (mounted) {
        setIsLoading(false);
      }
    };

    fetchPapersStreaming();

    return () => {
      mounted = false;
    };
  }, [queries]);

  if (isLoading && papers.length === 0) {
    return (
      <div className="flex-1 overflow-hidden flex items-center justify-center bg-gradient-to-br from-pink-50 via-purple-50 to-blue-50 dark:from-gray-900 dark:via-gray-900 dark:to-gray-900">
        <div className="text-center space-y-6 px-4">
          {/* Animated Icon */}
          <div className="relative inline-block">
            <div className="absolute inset-0 bg-gradient-to-r from-pink-500 via-purple-500 to-blue-500 rounded-full blur-xl opacity-50 animate-pulse"></div>
            <div className="relative w-20 h-20 bg-gradient-to-br from-pink-500 via-purple-500 to-blue-500 rounded-full flex items-center justify-center animate-bounce">
              <Sparkles className="w-10 h-10 text-white animate-spin" style={{ animationDuration: '3s' }} />
            </div>
          </div>

          {/* Loading Message */}
          <div className="space-y-2">
            <h2 className="text-2xl font-bold bg-gradient-to-r from-pink-600 via-purple-600 to-blue-600 bg-clip-text text-transparent">
              Finding perfect papers...
            </h2>
            <div className="flex items-center justify-center gap-1.5">
              <div className="w-2 h-2 bg-pink-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
              <div className="w-2 h-2 bg-purple-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
              <div className="w-2 h-2 bg-blue-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
            </div>
          </div>

          {/* Progress Indicator */}
          <div className="w-64 h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden mx-auto">
            <div className="h-full bg-gradient-to-r from-pink-500 via-purple-500 to-blue-500 animate-loadingBar"></div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-hidden animate-slideUpFadeIn relative">
      <Deck initialPapers={papers} />

      {/* Loading indicator for background queries */}
      {loadedQueries < queries.length && (
        <div className="absolute top-4 right-4 z-50 bg-white dark:bg-gray-800 rounded-full px-4 py-2 shadow-lg border border-gray-200 dark:border-gray-700">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-purple-500 animate-spin" style={{ animationDuration: '2s' }} />
            <span className="text-sm text-gray-600 dark:text-gray-300">
              Loading more... ({loadedQueries}/{queries.length})
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
