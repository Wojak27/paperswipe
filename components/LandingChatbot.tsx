"use client";

import { useState, useRef, KeyboardEvent } from "react";
import { Send, Sparkles, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { TypewriterText } from "./TypewriterText";

const placeholders = [
  "quantum computing...",
  "neural networks...",
  "climate change...",
  "machine learning...",
  "neuroscience...",
  "AI safety...",
];

export default function LandingChatbot() {
  const router = useRouter();
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [thinkingMessage, setThinkingMessage] = useState("");
  const [placeholderIndex, setPlaceholderIndex] = useState(0);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  // Rotate placeholder on focus
  const handleFocus = () => {
    intervalRef.current = setInterval(() => {
      setPlaceholderIndex((prev) => (prev + 1) % placeholders.length);
    }, 2000);
  };

  const handleBlur = () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };

  const handleSubmit = async () => {
    if (!input.trim() || isLoading) return;

    setIsLoading(true);
    setThinkingMessage("Analyzing your interests...");

    try {
      // Call the API to generate queries
      setThinkingMessage("Crafting search queries...");
      const response = await fetch("/api/generate-query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: input, numQueries: 2 }),
      });

      if (!response.ok) {
        throw new Error("Failed to generate queries");
      }

      const data = await response.json();

      // Use queries from API (fall back to parsing URLs for backward compatibility)
      setThinkingMessage("Finding relevant papers...");
      const queries =
        data.queries ||
        data.urls?.map((url: string) => {
          const urlObj = new URL(url);
          const query = urlObj.searchParams.get("query") || "";
          return decodeURIComponent(query).replace(/\+/g, " ");
        }) ||
        [];

      // Navigate to deck with queries and default mode
      setThinkingMessage("Preparing your deck...");
      if (queries.length > 0) {
        router.push(
          `/deck?queries=${encodeURIComponent(
            JSON.stringify(queries)
          )}&mode=new`
        );
      } else {
        // Fallback to just using the user's input
        router.push(`/deck?query=${encodeURIComponent(input)}&mode=new`);
      }
    } catch (error) {
      console.error("Error generating queries:", error);
      // Fallback: just use the user's input directly
      setThinkingMessage("Preparing your deck...");
      router.push(`/deck?query=${encodeURIComponent(input)}&mode=new`);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div className="w-full max-w-2xl mx-auto">
      <div className="relative group">
        {/* Glow effect */}
        <div className="absolute -inset-1 bg-gradient-to-r from-pink-500 via-purple-500 to-blue-500 rounded-2xl blur-lg opacity-30 group-hover:opacity-50 transition-opacity"></div>

        {/* Input container */}
        <div className="relative bg-white dark:bg-gray-900 rounded-xl sm:rounded-2xl shadow-2xl border-2 border-gray-200 dark:border-gray-700 overflow-hidden">
          <div className="flex items-center gap-2 sm:gap-3 p-3 sm:p-4">
            {/* Icon - hidden on very small screens */}
            <div className="flex-shrink-0 hidden xs:block">
              <div className="relative">
                <div className="absolute inset-0 bg-gradient-to-r from-pink-500 via-purple-500 to-blue-500 rounded-lg blur-md opacity-50"></div>
                <div className="relative w-8 h-8 sm:w-10 sm:h-10 bg-gradient-to-br from-pink-500 via-purple-500 to-blue-500 rounded-lg flex items-center justify-center">
                  <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                </div>
              </div>
            </div>

            {/* Input field */}
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              onFocus={handleFocus}
              onBlur={handleBlur}
              placeholder={`I'm into ${placeholders[placeholderIndex]}`}
              className="flex-1 min-w-0 bg-transparent border-none outline-none text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 text-base sm:text-lg font-medium"
              disabled={isLoading}
            />

            {/* Submit button */}
            <button
              onClick={handleSubmit}
              disabled={!input.trim() || isLoading}
              className="flex-shrink-0 w-10 h-10 sm:w-12 sm:h-12 bg-gradient-to-br from-pink-500 via-purple-500 to-blue-500 hover:from-pink-600 hover:via-purple-600 hover:to-blue-600 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg sm:rounded-xl flex items-center justify-center transition-all shadow-lg hover:shadow-xl hover:scale-105 disabled:hover:scale-100"
              aria-label="Find papers"
            >
              {isLoading ? (
                <Loader2 className="w-5 h-5 sm:w-6 sm:h-6 text-white animate-spin" />
              ) : (
                <Send className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
              )}
            </button>
          </div>

          {/* Helper text / Thinking message */}
          <div className="px-3 sm:px-4 pb-3 sm:pb-4 pt-0">
            {isLoading && thinkingMessage ? (
              <p className="text-xs text-purple-600 dark:text-purple-400 flex items-center gap-2 font-medium">
                <Loader2 className="w-3 h-3 animate-spin flex-shrink-0" />
                <TypewriterText text={thinkingMessage} speed={30} className="truncate" />
              </p>
            ) : (
              <p className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-2">
                <Sparkles className="w-3 h-3 flex-shrink-0" />
                <span className="hidden sm:inline">AI will curate a personalized deck of papers for you</span>
                <span className="sm:hidden">AI curates papers for you</span>
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Quick suggestions */}
      <div className="mt-3 sm:mt-4 flex flex-wrap gap-1.5 sm:gap-2 justify-center px-2 sm:px-0">
        {["LLMs", "Computer Vision", "Robotics", "Quantum"].map(
          (topic) => (
            <button
              key={topic}
              onClick={() => setInput(topic === "Quantum" ? "Quantum Computing" : topic)}
              disabled={isLoading}
              className="px-3 sm:px-4 py-1.5 sm:py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-full text-xs sm:text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 hover:border-pink-300 dark:hover:border-pink-600 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {topic}
            </button>
          )
        )}
      </div>
    </div>
  );
}
