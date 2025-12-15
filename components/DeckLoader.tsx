'use client';

import { useState, useEffect } from 'react';
import Deck from './Deck';
import { ArxivPaper } from '@/lib/papers';
import { Sparkles } from 'lucide-react';

interface DeckLoaderProps {
  papers: ArxivPaper[];
}

const loadingMessages = [
  'Curating your papers...',
  'Finding the perfect matches...',
  'Analyzing research trends...',
  'Building your deck...',
  'Almost ready...',
];

export default function DeckLoader({ papers }: DeckLoaderProps) {
  const [isLoading, setIsLoading] = useState(true);
  const [messageIndex, setMessageIndex] = useState(0);

  useEffect(() => {
    // Rotate loading messages
    const messageInterval = setInterval(() => {
      setMessageIndex((prev) => (prev + 1) % loadingMessages.length);
    }, 1500);

    // Show loading for at least 1 second for smooth transition
    const timer = setTimeout(() => {
      setIsLoading(false);
    }, 1000);

    return () => {
      clearInterval(messageInterval);
      clearTimeout(timer);
    };
  }, []);

  if (isLoading) {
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
            <h2 className="text-2xl font-bold bg-gradient-to-r from-pink-600 via-purple-600 to-blue-600 bg-clip-text text-transparent animate-fadeIn">
              {loadingMessages[messageIndex]}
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

          {/* Paper Count */}
          <p className="text-sm text-gray-600 dark:text-gray-400 animate-fadeIn">
            Found {papers.length} paper{papers.length !== 1 ? 's' : ''} for you
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-hidden animate-slideUpFadeIn">
      <Deck initialPapers={papers} />
    </div>
  );
}
