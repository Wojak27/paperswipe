"use client";

import { useState, useEffect, useRef } from "react";
import { X, Pencil, Check, Plus } from "lucide-react";
import SmartSearchInput from "@/components/SmartSearchInput";
import { useRouter, useSearchParams } from "next/navigation";
import { SearchTag } from "@/components/SmartSearchInput";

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

// Helper to get/set per-tab mode preferences in localStorage
const getTabMode = (tabId: string): string => {
  if (typeof window === 'undefined') return 'new';
  try {
    const modes = JSON.parse(localStorage.getItem('tab-modes') || '{}');
    return modes[tabId] || 'new'; // Default to 'new' if no preference saved
  } catch {
    return 'new';
  }
};

const setTabMode = (tabId: string, mode: string): void => {
  if (typeof window === 'undefined') return;
  try {
    const modes = JSON.parse(localStorage.getItem('tab-modes') || '{}');
    modes[tabId] = mode;
    localStorage.setItem('tab-modes', JSON.stringify(modes));
  } catch (error) {
    console.error('Error saving tab mode:', error);
  }
};

export default function DeckTabs({ hasQueries = false }: DeckTabsProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  // Always include the permanent "New Deck" tab
  const [decks, setDecks] = useState<DeckTab[]>([
    { id: "new-deck", name: "New Deck", queries: [], isNew: true },
  ]);
  const [activeTab, setActiveTab] = useState("new-deck");
  const [editingDeckId, setEditingDeckId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const editInputRef = useRef<HTMLInputElement>(null);

  // Helper function to build consistent deck URLs
  const buildDeckUrl = (deckId: string, queries?: string[], mode?: string): string => {
    const params = new URLSearchParams();
    params.set('tab', deckId);
    if (queries && queries.length > 0) {
      params.set('queries', JSON.stringify(queries));
      // Use provided mode, or fall back to cached mode for this tab, or default to 'new'
      params.set('mode', mode || getTabMode(deckId));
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

          // Always start with the permanent "New Deck" tab
          const newDeckTab: DeckTab = {
            id: "new-deck",
            name: "New Deck",
            queries: [],
            isNew: true
          };

          if (savedDecks && savedDecks.length > 0) {
            const tabParam = searchParams.get("tab");

            // Filter out any "new-deck" entries and format saved decks
            const formattedDecks = savedDecks
              .filter((deck: any) => deck.id !== "new-deck")
              .map((deck: any) => ({
                id: deck.id,
                name: deck.name,
                queries: deck.queries || [],
                isNew: false, // Saved decks are never "new"
                position: deck.position,
              }));

            // Combine saved decks with "New Deck" tab at the end
            setDecks([...formattedDecks, newDeckTab]);

            // Determine which tab should be active
            let targetTab: string;
            if (tabParam) {
              // If tab parameter exists and matches a deck, use it
              if (formattedDecks.find((d: DeckTab) => d.id === tabParam) || tabParam === "new-deck") {
                targetTab = tabParam;
              } else {
                // Invalid tab parameter, default to first saved deck
                targetTab = formattedDecks[0].id;
              }
            } else {
              // No tab parameter, default to first saved deck
              targetTab = formattedDecks[0].id;
            }

            setActiveTab(targetTab);

            // Auto-navigate to show queries if needed
            if (!hasQueries && !tabParam) {
              const firstDeck = formattedDecks[0];
              if (firstDeck.queries && firstDeck.queries.length > 0) {
                // Use cached mode for this deck
                const cachedMode = getTabMode(firstDeck.id);
                router.push(buildDeckUrl(firstDeck.id, firstDeck.queries, cachedMode));
              }
            }
          } else {
            // No saved decks, only show "New Deck" tab
            setDecks([newDeckTab]);
            setActiveTab("new-deck");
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

    // Can't delete the "New Deck" tab
    if (deckId === "new-deck") {
      return;
    }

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

    // If we deleted the active tab, switch to "New Deck" tab
    if (activeTab === deckId) {
      setActiveTab("new-deck");
      router.push(buildDeckUrl("new-deck"));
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

  const createDeckFromQueries =
    (deckId: string) => async (queries: string[], name?: string) => {
      // Generate a smart name from queries if not provided
      const deckName = name || generateDeckName(queries);

      // If this is the "new-deck" tab, create a new deck in the database
      let finalDeckId = deckId;
      if (deckId === "new-deck") {
        try {
          const response = await fetch("/api/decks", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: deckName,
              queries,
              position: decks.length - 1, // Position before the "New Deck" tab
            }),
          });

          if (response.ok) {
            const { deck } = await response.json();
            finalDeckId = deck.id;

            // Add the new deck to the list (before "New Deck" tab)
            const newDeck: DeckTab = {
              id: deck.id,
              name: deckName,
              queries,
              isNew: false,
              position: deck.position,
            };

            // Insert before the last item (which is "New Deck")
            const updatedDecks = [...decks.slice(0, -1), newDeck, decks[decks.length - 1]];
            setDecks(updatedDecks);
          } else if (response.status === 403) {
            // Hit deck limit for free users
            const { error } = await response.json();
            alert(
              error ||
                "You've reached the maximum number of decks for free users. Upgrade to Pro for unlimited decks."
            );
            return;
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

          // Update the deck in local state
          const updatedDecks = decks.map((d) =>
            d.id === deckId ? { ...d, queries, name: deckName, isNew: false } : d
          );
          setDecks(updatedDecks);
        } catch (error) {
          console.error("Error updating deck:", error);
        }
      }

      setActiveTab(finalDeckId);

      // Save the initial mode preference for this new deck
      setTabMode(finalDeckId, 'new');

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
                  // Navigate with tab parameter, using cached mode for this tab
                  const cachedMode = getTabMode(deck.id);
                  console.log(`[DeckTabs] Switching to tab ${deck.id}, cached mode: ${cachedMode}`);
                  router.push(buildDeckUrl(deck.id, deck.queries, cachedMode));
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
                    {deck.id !== "new-deck" && (
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={(e) => startEditing(deck.id, deck.name, e)}
                          className="p-0.5 hover:bg-gray-200 dark:hover:bg-gray-700 rounded flex-shrink-0"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          onClick={(e) => removeDeck(deck.id, e)}
                          className="p-0.5 hover:bg-gray-200 dark:hover:bg-gray-700 rounded flex-shrink-0"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Tab Content */}
      {activeDeck?.isNew && !hasQueries ? (
          <div className="h-full w-full max-w-4xl mx-auto px-4 py-8">
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
                 <h2 className="text-xl font-semibold mb-4 text-center">Create a New Deck</h2>
                 <p className="text-gray-500 text-center mb-6">
                    Search for authors, topics, journals, institutions, or keywords to build a custom feed of papers.
                 </p>
                 <SmartSearchInput
                    variant="hero"
                    singleSelectMode={true}
                    onSearch={(tags: SearchTag[]) => {
                        // Convert tags to string queries for deck persistence
                        // Uses prefixed format that matches OpenAlex filter syntax
                        const queries = tags.map((tag: SearchTag) => {
                            switch (tag.type) {
                                case 'author': return `author:${tag.id}`;
                                case 'topic': return `topic:${tag.id}`;
                                case 'source': return `source:${tag.id}`;
                                case 'institution': return `institution:${tag.id}`;
                                case 'work': return `related_to:${tag.id}`;
                                default: return tag.label; // keyword search
                            }
                        });
                        if (activeDeck?.id) {
                            // Use the label(s) of the tags as the deck name if available
                            const deckName = tags.length > 0 ? tags.map(t => t.label).join(', ') : undefined;
                            createDeckFromQueries(activeDeck.id)(queries, deckName);
                        }
                    }}
                 />
            </div>
          </div>
      ) : null}
    </>
  );
}
