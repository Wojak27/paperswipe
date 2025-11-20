"use client";

import { useState, useEffect } from "react";
import { Plus, X } from "lucide-react";
import QueryChatbot from "./QueryChatbot";
import { useRouter, useSearchParams } from "next/navigation";

interface DeckTab {
  id: string;
  name: string;
  queries: string[];
  isNew: boolean; // true if this tab should show the chatbot
  position?: number;
}

interface DeckTabsProps {
  hasQueries?: boolean;
}

export default function DeckTabs({ hasQueries = false }: DeckTabsProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [decks, setDecks] = useState<DeckTab[]>([
    { id: "default", name: "Deck 1", queries: [], isNew: !hasQueries },
  ]);
  const [activeTab, setActiveTab] = useState("default");

  // Load decks from database on mount
  useEffect(() => {
    const loadDecks = async () => {
      try {
        const response = await fetch("/api/decks");
        if (response.ok) {
          const { decks: savedDecks } = await response.json();
          if (savedDecks && savedDecks.length > 0) {
            const tabParam = searchParams.get("tab");

            const formattedDecks = savedDecks.map(
              (deck: any) => ({
                id: deck.id,
                name: deck.name,
                queries: deck.queries || [],
                // Mark deck as new if it's the tab we're navigating to and has no queries
                isNew:
                  tabParam === deck.id &&
                  (!deck.queries || deck.queries.length === 0),
                position: deck.position,
              })
            );
            setDecks(formattedDecks);

            // Determine which tab should be active
            let targetTab: string;
            if (
              tabParam &&
              formattedDecks.find((d: DeckTab) => d.id === tabParam)
            ) {
              // Tab parameter in URL - use that deck
              targetTab = tabParam;
            } else {
              // Default to first deck
              targetTab = formattedDecks[0].id;
            }

            setActiveTab(targetTab);

            // Auto-navigate to show queries if needed
            if (!hasQueries && !tabParam) {
              const firstDeck = formattedDecks[0];
              if (firstDeck.queries && firstDeck.queries.length > 0) {
                router.push(
                  `/deck?tab=${firstDeck.id}&queries=${encodeURIComponent(
                    JSON.stringify(firstDeck.queries)
                  )}&mode=new`
                );
              }
            }
          }
        }
      } catch (error) {
        console.error("Error loading decks:", error);
      }
    };

    loadDecks();
  }, [hasQueries, router, searchParams]);

  const addNewDeck = async () => {
    const newDeck: DeckTab = {
      id: `deck-${Date.now()}`,
      name: `Deck ${decks.length + 1}`,
      queries: [],
      isNew: true, // Show chatbot in new tabs
      position: decks.length,
    };

    // Save to database
    try {
      const response = await fetch("/api/decks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newDeck.name,
          queries: newDeck.queries,
          position: newDeck.position,
        }),
      });

      if (response.ok) {
        const { deck } = await response.json();
        // Use the database ID
        newDeck.id = deck.id;

        setDecks([...decks, newDeck]);
        setActiveTab(newDeck.id);

        // Navigate to deck with "tab" parameter
        router.push(`/deck?tab=${newDeck.id}`);
      } else if (response.status === 403) {
        // Hit deck limit for free users
        const { error } = await response.json();
        alert(
          error ||
            "You've reached the maximum number of decks for free users. Upgrade to Pro for unlimited decks."
        );
      } else {
        console.error("Error creating deck:", await response.text());
        alert("Failed to create deck. Please try again.");
      }
    } catch (error) {
      console.error("Error creating deck:", error);
      alert("Failed to create deck. Please try again.");
    }
  };

  const removeDeck = async (deckId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (decks.length === 1) return; // Don't remove the last deck

    // Delete from database
    try {
      await fetch(`/api/decks/${deckId}`, {
        method: "DELETE",
      });
    } catch (error) {
      console.error("Error deleting deck:", error);
    }

    const newDecks = decks.filter((d) => d.id !== deckId);
    setDecks(newDecks);

    if (activeTab === deckId) {
      setActiveTab(newDecks[0].id);
    }
  };

  const generateDeckName = (queries: string[]): string => {
    if (queries.length === 0) return "New Deck";

    // Take the first query and extract key terms
    const firstQuery = queries[0];

    // Remove common words, citation marks, and clean up
    const cleanQuery = firstQuery
      .replace(/papers?\s+(on|about|related to)\s+/gi, "")
      .replace(/research\s+(on|about|in)\s+/gi, "")
      .replace(/studies?\s+(on|about|in)\s+/gi, "")
      .replace(/["""'''`]/g, "") // Remove all types of quotation marks
      .trim();

    // Capitalize first letter and limit length
    const name = cleanQuery.charAt(0).toUpperCase() + cleanQuery.slice(1);

    // Truncate if too long
    return name.length > 25 ? name.substring(0, 25) + "..." : name;
  };

  const createDeckFromQueries =
    (deckId: string) => async (queries: string[], name?: string) => {
      // Generate a smart name from queries if not provided
      const deckName = name || generateDeckName(queries);

      // Update in database
      try {
        await fetch(`/api/decks/${deckId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: deckName,
            queries,
          }),
        });
      } catch (error) {
        console.error("Error updating deck:", error);
      }

      // Update the deck with queries and navigate
      const updatedDecks = decks.map((d) =>
        d.id === deckId ? { ...d, queries, name: deckName, isNew: false } : d
      );
      setDecks(updatedDecks);

      // Navigate to deck page with queries and default mode
      router.push(
        `/deck?queries=${encodeURIComponent(JSON.stringify(queries))}&mode=new`
      );
    };

  const activeDeck = decks.find((d) => d.id === activeTab);

  return (
    <>
      {/* Tab Bar */}
      <div className="border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900">
        <div className="container mx-auto px-4">
          <div className="flex items-center gap-2 overflow-x-auto">
            {/* Deck Tabs */}
            {decks.map((deck) => (
              <button
                key={deck.id}
                onClick={() => {
                  setActiveTab(deck.id);
                  // If deck has queries, navigate to show them
                  if (deck.queries && deck.queries.length > 0) {
                    router.push(
                      `/deck?queries=${encodeURIComponent(
                        JSON.stringify(deck.queries)
                      )}&mode=new`
                    );
                  } else {
                    // If no queries, just go to deck page (will show chatbot)
                    router.push("/deck");
                  }
                }}
                className={`
                  relative group flex items-center gap-2 px-4 py-3 text-sm font-medium
                  transition-all duration-200
                  ${
                    activeTab === deck.id
                      ? "text-pink-600 dark:text-pink-400 border-b-2 border-pink-500 dark:border-pink-500"
                      : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
                  }
                `}
              >
                <span className="truncate max-w-[150px]">{deck.name}</span>
                {decks.length > 1 && (
                  <button
                    onClick={(e) => removeDeck(deck.id, e)}
                    className="opacity-0 group-hover:opacity-100 transition-opacity p-0.5 hover:bg-gray-200 dark:hover:bg-gray-700 rounded flex-shrink-0"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </button>
            ))}

            {/* Add New Deck Button - only show if there's no new deck already */}
            {!decks.some((d) => d.isNew) && (
              <button
                onClick={addNewDeck}
                className="flex items-center gap-1.5 px-3 py-2 text-sm text-gray-600 dark:text-gray-400 hover:text-pink-600 dark:hover:text-pink-400 hover:bg-pink-50 dark:hover:bg-pink-900/20 rounded-lg transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>New Deck</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Tab Content */}
      {activeDeck?.isNew && !hasQueries ? (
        <div className="flex-1 overflow-hidden">
          {/* Show chatbot for new tabs - centered initially, then full height */}
          <div className="h-full w-full flex items-center justify-center">
            <div className="w-full max-w-4xl">
              <QueryChatbot
                onDeckCreated={createDeckFromQueries(activeDeck.id)}
              />
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
