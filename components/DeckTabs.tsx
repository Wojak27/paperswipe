"use client";

import { useState, useEffect, useRef } from "react";
import { X, Pencil, Check, Plus } from "lucide-react";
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
  const [editingDeckId, setEditingDeckId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const editInputRef = useRef<HTMLInputElement>(null);

  // Helper function to build consistent deck URLs
  const buildDeckUrl = (deckId: string, queries?: string[], mode?: string): string => {
    const params = new URLSearchParams();
    params.set('tab', deckId);
    if (queries && queries.length > 0) {
      params.set('queries', JSON.stringify(queries));
      params.set('mode', mode || 'new');
    }
    return `/deck?${params.toString()}`;
  };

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

  const removeDeck = async (deckId: string, e: React.MouseEvent) => {
    e.stopPropagation();

    // Delete from database (skip for default deck)
    if (deckId !== "default") {
      try {
        await fetch(`/api/decks/${deckId}`, {
          method: "DELETE",
        });
      } catch (error) {
        console.error("Error deleting deck:", error);
      }
    }

    const newDecks = decks.filter((d) => d.id !== deckId);

    // If this was the last deck, show chatbot with default deck
    if (newDecks.length === 0) {
      const defaultDeck = { id: "default", name: "Deck 1", queries: [], isNew: true };
      setDecks([defaultDeck]);
      setActiveTab("default");
      router.push("/deck");
      return;
    }

    setDecks(newDecks);

    // If we deleted the active tab, switch to first remaining deck
    if (activeTab === deckId) {
      const nextDeck = newDecks[0];
      setActiveTab(nextDeck.id);
      router.push(buildDeckUrl(nextDeck.id, nextDeck.queries));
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

  const startEditing = (deckId: string, currentName: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingDeckId(deckId);
    setEditingName(currentName);
    setTimeout(() => editInputRef.current?.focus(), 0);
  };

  const saveRename = async (deckId: string) => {
    if (!editingName.trim() || deckId === "default") {
      setEditingDeckId(null);
      return;
    }

    // Update in database
    try {
      await fetch(`/api/decks/${deckId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: editingName.trim() }),
      });

      // Update local state
      setDecks(decks.map((d) =>
        d.id === deckId ? { ...d, name: editingName.trim() } : d
      ));
    } catch (error) {
      console.error("Error renaming deck:", error);
    }

    setEditingDeckId(null);
  };

  const cancelEditing = () => {
    setEditingDeckId(null);
    setEditingName("");
  };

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
        router.push(buildDeckUrl(newDeck.id));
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

  const createDeckFromQueries =
    (deckId: string) => async (queries: string[], name?: string) => {
      // Generate a smart name from queries if not provided
      const deckName = name || generateDeckName(queries);

      // If this is the default deck, create it in the database first
      let finalDeckId = deckId;
      if (deckId === "default") {
        try {
          const response = await fetch("/api/decks", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: deckName,
              queries,
              position: 0,
            }),
          });

          if (response.ok) {
            const { deck } = await response.json();
            finalDeckId = deck.id;
          }
        } catch (error) {
          console.error("Error creating deck:", error);
          return;
        }
      } else {
        // Update existing deck in database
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
      }

      // Update the deck with queries and navigate
      const updatedDecks = decks.map((d) =>
        d.id === deckId ? { ...d, id: finalDeckId, queries, name: deckName, isNew: false } : d
      );
      setDecks(updatedDecks);
      setActiveTab(finalDeckId);

      // Navigate to deck page with queries, tab parameter, and default mode
      router.push(buildDeckUrl(finalDeckId, queries, 'new'));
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
                  if (editingDeckId === deck.id) return; // Don't navigate when editing
                  setActiveTab(deck.id);
                  // Navigate with tab parameter
                  router.push(buildDeckUrl(deck.id, deck.queries));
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
                {editingDeckId === deck.id ? (
                  <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                    <input
                      ref={editInputRef}
                      type="text"
                      value={editingName}
                      onChange={(e) => setEditingName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') saveRename(deck.id);
                        if (e.key === 'Escape') cancelEditing();
                      }}
                      onBlur={() => saveRename(deck.id)}
                      className="px-2 py-1 text-sm border border-pink-300 dark:border-pink-600 rounded bg-white dark:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-pink-500"
                      style={{ width: '120px' }}
                    />
                    <button
                      onClick={() => saveRename(deck.id)}
                      className="p-0.5 hover:bg-gray-200 dark:hover:bg-gray-700 rounded flex-shrink-0"
                    >
                      <Check className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <>
                    <span className="truncate max-w-[150px]">{deck.name}</span>
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      {deck.id !== "default" && (
                        <button
                          onClick={(e) => startEditing(deck.id, deck.name, e)}
                          className="p-0.5 hover:bg-gray-200 dark:hover:bg-gray-700 rounded flex-shrink-0"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                      )}
                      <button
                        onClick={(e) => removeDeck(deck.id, e)}
                        className="p-0.5 hover:bg-gray-200 dark:hover:bg-gray-700 rounded flex-shrink-0"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </>
                )}
              </button>
            ))}

            {/* Add New Deck Button */}
            <button
              onClick={addNewDeck}
              className="flex items-center gap-1.5 px-3 py-2 text-sm text-gray-600 dark:text-gray-400 hover:text-pink-600 dark:hover:text-pink-400 hover:bg-pink-50 dark:hover:bg-pink-900/20 rounded-lg transition-colors flex-shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>New Deck</span>
            </button>
          </div>
        </div>
      </div>

      {/* Tab Content */}
      {activeDeck?.isNew && !hasQueries ? (
        <div className="flex-1 overflow-hidden min-h-0">
          {/* Show chatbot for new tabs */}
          <div className="h-full w-full max-w-4xl mx-auto px-4">
            <QueryChatbot
              onDeckCreated={createDeckFromQueries(activeDeck.id)}
            />
          </div>
        </div>
      ) : null}
    </>
  );
}
