"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { X, Pencil, Check, Plus, Clock, Quote, Share2, BookOpen, ChevronDown, Search, User, Hash, Building, FileText, GripVertical, Layers, Sparkles } from "lucide-react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  horizontalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import SmartSearchInput from "@/components/search/SmartSearchInput";
import { useRouter, useSearchParams } from "next/navigation";
import { SearchTag } from "@/components/search/SmartSearchInput";
import { FeedMode } from "@/hooks/useFeedMode";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import DeckLimitModal from "@/components/swipe-deck/DeckLimitModal";

interface DeckTab {
  id: string;
  name: string;
  queries: string[];
  isNew: boolean; // true if this tab should show the chatbot
  position?: number;
  feed_mode?: string; // persisted in DB for cross-device sync
}

interface DeckTabsProps {
  hasQueries?: boolean;
}

// Helper to get/set per-tab mode preferences in localStorage
// localStorage acts as a fast cache; the database is the source of truth
const getTabMode = (tabId: string, fallback?: string): string => {
  if (typeof window === 'undefined') return fallback || 'new';
  try {
    const modes = JSON.parse(localStorage.getItem('tab-modes') || '{}');
    return modes[tabId] || fallback || 'new';
  } catch {
    return fallback || 'new';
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

// Mode emoji mapping for tab titles
const getModeEmoji = (mode: string): string => {
  switch (mode) {
    case 'new': return '\u{1F552}'; // clock
    case 'relevant': return '\u{2728}'; // sparkles
    case 'citations': return '\u{1F4CA}'; // chart
    case 'related': return '\u{1F517}'; // link
    case 'references': return '\u{1F4D6}'; // book
    default: return '';
  }
};

// Helper to get/set include-seen preference per deck
const getIncludeSeen = (tabId: string): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    const data = JSON.parse(localStorage.getItem('deck-include-seen') || '{}');
    return !!data[tabId];
  } catch {
    return false;
  }
};

const setIncludeSeen = (tabId: string, include: boolean): void => {
  if (typeof window === 'undefined') return;
  try {
    const data = JSON.parse(localStorage.getItem('deck-include-seen') || '{}');
    data[tabId] = include;
    localStorage.setItem('deck-include-seen', JSON.stringify(data));
  } catch (error) {
    console.error('Error saving include-seen preference:', error);
  }
};

// SortableTab component for drag-drop reordering
interface SortableTabProps {
  deck: DeckTab;
  activeTab: string;
  editingDeckId: string | null;
  editingName: string;
  editInputRef: React.RefObject<HTMLInputElement>;
  setEditingName: (name: string) => void;
  saveRename: (deckId: string) => void;
  cancelEditing: () => void;
  startEditing: (deckId: string, currentName: string, e: React.MouseEvent) => void;
  removeDeck: (deckId: string, e: React.MouseEvent) => void;
  onTabClick: (deck: DeckTab) => void;
  getEntityCount: (deck: DeckTab) => number | null;
  formatCount: (count: number) => string;
}

function SortableTab({
  deck,
  activeTab,
  editingDeckId,
  editingName,
  editInputRef,
  setEditingName,
  saveRename,
  cancelEditing,
  startEditing,
  removeDeck,
  onTabClick,
  getEntityCount,
  formatCount,
}: SortableTabProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: deck.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 1 : 0,
  };

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          ref={setNodeRef}
          style={style}
          {...attributes}
          {...listeners}
          onClick={() => {
            if (editingDeckId === deck.id) return;
            onTabClick(deck);
          }}
          className={`
            relative group flex items-center gap-2 px-3 py-2 text-sm font-medium whitespace-nowrap
            transition-all duration-150 cursor-grab active:cursor-grabbing border
            ${
              activeTab === deck.id
                ? "bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-600 border-b-white dark:border-b-gray-900 -mb-px z-10 text-gray-900 dark:text-gray-100"
                : "bg-gray-50 dark:bg-gray-800/60 border-gray-200 dark:border-gray-700 border-b-gray-300 dark:border-b-gray-600 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700/60 hover:text-gray-700 dark:hover:text-gray-300"
            }
            ${isDragging ? "shadow-lg z-20" : ""}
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
                className="px-2 py-1 text-sm border border-blue-300 dark:border-blue-600 rounded bg-white dark:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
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
              <span className="flex items-center gap-1">
                <span className="truncate max-w-[150px]">
                  {getModeEmoji(getTabMode(deck.id))} {deck.name}
                </span>
                {getEntityCount(deck) && (
                  <span className="text-xs opacity-60 font-normal">
                    ({formatCount(getEntityCount(deck)!)})
                  </span>
                )}
              </span>
              <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    startEditing(deck.id, deck.name, e);
                  }}
                  className="p-0.5 hover:bg-gray-200 dark:hover:bg-gray-700 rounded flex-shrink-0"
                >
                  <Pencil className="w-3 h-3" />
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    removeDeck(deck.id, e);
                  }}
                  className="p-0.5 hover:bg-gray-200 dark:hover:bg-gray-700 rounded flex-shrink-0"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </>
          )}
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom">
        <p>{deck.name}</p>
        {deck.queries.length > 0 && (
          <p className="text-xs text-muted-foreground mt-1">
            {deck.queries[0].length > 50
              ? deck.queries[0].substring(0, 50) + '...'
              : deck.queries[0]}
          </p>
        )}
      </TooltipContent>
    </Tooltip>
  );
}

export default function DeckTabs({ hasQueries = false }: DeckTabsProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Get initial tab from URL to avoid flash of wrong tab
  const initialTab = searchParams.get("tab") || "new-deck";

  // Always include the permanent "New Deck" tab
  const [decks, setDecks] = useState<DeckTab[]>([
    { id: "new-deck", name: "New Deck", queries: [], isNew: true },
  ]);
  const [activeTab, setActiveTab] = useState(initialTab);
  const [editingDeckId, setEditingDeckId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const editInputRef = useRef<HTMLInputElement>(null!);

  // State for new deck creation with sorting preference
  const [pendingTag, setPendingTag] = useState<SearchTag | null>(null);
  const [pendingMode, setPendingMode] = useState<FeedMode>('new');
  const [includeSeenPapers, setIncludeSeenPapers] = useState(false);

  // State for preview results
  const [previewResults, setPreviewResults] = useState<any[]>([]);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [previewTotalCount, setPreviewTotalCount] = useState<number | null>(null);

  // State for entity paper counts
  const [entityCounts, setEntityCounts] = useState<Map<string, number>>(new Map());
  const fetchedEntityIdsRef = useRef<Set<string>>(new Set());

  // State for deck limit modal
  const [showDeckLimitModal, setShowDeckLimitModal] = useState(false);

  // Drag-drop sensors with activation constraint to distinguish click from drag
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8, // 8px movement required before drag starts
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Handle drag end - reorder decks and persist to database
  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;

    if (!over || active.id === over.id) {
      return;
    }

    // Get sortable decks (exclude "new-deck")
    const sortableDecks = decks.filter(d => d.id !== 'new-deck');
    const newDeckTab = decks.find(d => d.id === 'new-deck');

    const oldIndex = sortableDecks.findIndex(d => d.id === active.id);
    const newIndex = sortableDecks.findIndex(d => d.id === over.id);

    if (oldIndex === -1 || newIndex === -1) {
      return;
    }

    // Reorder the sortable decks
    const reorderedDecks = arrayMove(sortableDecks, oldIndex, newIndex);

    // Add "New Deck" back at the end
    const updatedDecks = newDeckTab ? [...reorderedDecks, newDeckTab] : reorderedDecks;
    setDecks(updatedDecks);

    // Persist new positions to database
    const deckPositions = reorderedDecks.map((deck, index) => ({
      id: deck.id,
      position: index,
    }));

    try {
      await fetch('/api/decks/reorder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deckIds: deckPositions }),
      });
      console.log('[DeckTabs] Deck positions updated');
    } catch (error) {
      console.error('[DeckTabs] Error persisting deck order:', error);
    }
  };

  // Get available sorting modes based on tag type
  const getSortingModes = (tagType: string) => {
    if (tagType === 'work') {
      // For papers: References, Citations, Related
      return [
        { value: 'references' as FeedMode, label: 'References', icon: BookOpen, description: 'Papers referenced by this one' },
        { value: 'citations' as FeedMode, label: 'Citations', icon: Quote, description: 'Papers that cite this one' },
        { value: 'related' as FeedMode, label: 'Related', icon: Share2, description: 'Similar papers' },
      ];
    }
    if (tagType === 'keyword') {
      // For keyword searches: Relevance, Newest, Citations
      return [
        { value: 'relevant' as FeedMode, label: 'Relevance', icon: Sparkles, description: 'Most relevant papers' },
        { value: 'new' as FeedMode, label: 'Newest', icon: Clock, description: 'Latest papers' },
        { value: 'citations' as FeedMode, label: 'Citations', icon: Quote, description: 'Most cited papers' },
      ];
    }
    // For entities (author, topic, source, institution): Newest, Citations
    return [
      { value: 'new' as FeedMode, label: 'Newest', icon: Clock, description: 'Latest papers' },
      { value: 'citations' as FeedMode, label: 'Citations', icon: Quote, description: 'Most cited papers' },
    ];
  };

  // Get icon for tag type
  const getTagIcon = (type: string) => {
    switch (type) {
      case 'author': return User;
      case 'topic': return Hash;
      case 'source': return BookOpen;
      case 'institution': return Building;
      case 'work': return FileText;
      default: return Search;
    }
  };

  // Get color for tag type
  const getTagColor = (type: string) => {
    switch (type) {
      case 'author': return 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300 border-blue-200 dark:border-blue-800';
      case 'topic': return 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300 border-purple-200 dark:border-purple-800';
      case 'source': return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
      case 'institution': return 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300 border-amber-200 dark:border-amber-800';
      case 'work': return 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-blue-300 border-blue-200 dark:border-blue-800';
      default: return 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300 border-gray-200 dark:border-gray-700';
    }
  };

  // Fetch preview results based on tag and mode
  const fetchPreviewResults = async (tag: SearchTag, mode: FeedMode) => {
    setIsLoadingPreview(true);
    setPreviewResults([]);
    setPreviewTotalCount(null);

    try {
      let papers: any[] = [];
      let totalCount: number | null = null;
      // Map mode to sortBy parameter: 'new' -> 'date', 'relevant' -> 'relevance', 'citations' -> 'citations'
      const sortBy = mode === 'new' ? 'date' : mode === 'citations' ? 'citations' : 'relevance';

      if (tag.type === 'work') {
        // For papers, use different queries based on mode
        let query = `related_to:${tag.id}`;
        if (mode === 'references') {
          query = `cited_by:${tag.id}`;
        } else if (mode === 'relevant') {
          // Citations = papers that cite this one - not directly supported, use related
          query = `related_to:${tag.id}`;
        }

        const response = await fetch('/api/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query,
            maxResults: 20,
            sortBy: 'relevance',
          }),
        });
        if (response.ok) {
          const data = await response.json();
          papers = data.papers || [];
          totalCount = data.totalCount || data.count || papers.length;
        }
      } else if (tag.type === 'keyword') {
        // For keywords, use regular search
        const response = await fetch('/api/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: tag.label,
            maxResults: 20,
            sortBy,
          }),
        });
        if (response.ok) {
          const data = await response.json();
          papers = data.papers || [];
          totalCount = data.totalCount || data.count || papers.length;
        }
      } else {
        // For author, topic, source, institution - use entities API
        // The entities API sorts by cited_by_count desc by default
        // For 'new' mode, we need to use a different approach
        if (mode === 'new') {
          // Use search API with prefix query for date sorting
          const prefixMap: Record<string, string> = {
            author: 'author',
            topic: 'topic',
            source: 'source',
            institution: 'institution',
          };
          const prefix = prefixMap[tag.type];
          if (prefix) {
            const response = await fetch('/api/search', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                query: `${prefix}:${tag.id}`,
                maxResults: 20,
                sortBy: 'date',
              }),
            });
            if (response.ok) {
              const data = await response.json();
              papers = data.papers || [];
              totalCount = data.totalCount || data.count || papers.length;
            }
          }
        } else {
          // For citations/relevance mode, use entities API (default sort by cited_by_count)
          const response = await fetch(`/api/entities/${tag.type}/${tag.id}/works?per_page=20`);
          if (response.ok) {
            const data = await response.json();
            papers = data.works || [];
            totalCount = data.meta?.count || papers.length;
          }
        }
      }

      // Use worksCount from tag if available (from OpenAlex autocomplete)
      if (totalCount === null || totalCount === papers.length) {
        totalCount = tag.worksCount || papers.length;
      }

      setPreviewResults(papers);
      setPreviewTotalCount(totalCount);
    } catch (error) {
      console.error('[DeckTabs] Error fetching preview:', error);
      setPreviewResults([]);
      setPreviewTotalCount(null);
    } finally {
      setIsLoadingPreview(false);
    }
  };

  // Handle tag selection from SmartSearchInput
  const handleTagSelect = async (tags: SearchTag[]) => {
    if (tags.length > 0) {
      const tag = tags[0];
      setPendingTag(tag);
      // Set default mode based on tag type:
      // - work: related papers
      // - keyword: relevance (OpenAlex native ranking)
      // - entities (author, topic, source, institution): citations
      const defaultMode = tag.type === 'work' ? 'related' : tag.type === 'keyword' ? 'relevant' : 'citations';
      setPendingMode(defaultMode);

      // Fetch preview results with default mode
      fetchPreviewResults(tag, defaultMode);
    }
  };

  // Handle mode change - refetch preview with new sorting
  const handleModeChange = (newMode: FeedMode) => {
    setPendingMode(newMode);
    if (pendingTag) {
      fetchPreviewResults(pendingTag, newMode);
    }
  };

  // Clear pending tag and preview results
  const clearPendingTag = () => {
    setPendingTag(null);
    setPendingMode('new');
    setPreviewResults([]);
    setIsLoadingPreview(false);
    setPreviewTotalCount(null);
  };

  // Create deck with pending tag and mode
  const createDeckWithPendingTag = async () => {
    if (!pendingTag || !activeDeck?.id) return;

    // Convert tag to query string
    let query: string;
    switch (pendingTag.type) {
      case 'author': query = `author:${pendingTag.id}`; break;
      case 'topic': query = `topic:${pendingTag.id}`; break;
      case 'source': query = `source:${pendingTag.id}`; break;
      case 'institution': query = `institution:${pendingTag.id}`; break;
      case 'work': query = `related_to:${pendingTag.id}`; break;
      default: query = pendingTag.label;
    }

    const queries = [query];
    const deckName = pendingTag.label;

    // Create deck with the selected mode, and save include-seen preference after deck is created
    const createFn = createDeckFromQueriesWithMode(activeDeck.id);
    await createFn(queries, deckName, pendingMode);

    // Save include-seen preference for the newly created deck (find it by name since we just created it)
    if (includeSeenPapers) {
      const createdDeck = decks.find(d => d.name === deckName && d.id !== 'new-deck');
      if (createdDeck) {
        setIncludeSeen(createdDeck.id, true);
      }
    }

    // Clear pending state
    setIncludeSeenPapers(false);
    clearPendingTag();
  };

  // Helper function to build consistent deck URLs
  const buildDeckUrl = (deckId: string, queries?: string[], mode?: string): string => {
    const params = new URLSearchParams();
    params.set('tab', deckId);
    if (queries && queries.length > 0) {
      params.set('queries', JSON.stringify(queries));
      // Use provided mode, or fall back to cached mode for this tab, or default to 'new'
      params.set('mode', mode || getTabMode(deckId));
    }
    return `/console/deck?${params.toString()}`;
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
                feed_mode: deck.feed_mode || 'new',
              }));

            // Seed localStorage from DB feed_mode (DB is source of truth for cross-device)
            // Always overwrite localStorage with DB values to ensure cross-device sync
            for (const deck of formattedDecks) {
              if (deck.feed_mode) {
                setTabMode(deck.id, deck.feed_mode);
              }
            }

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

            // Auto-navigate to show queries if URL doesn't have them
            if (!hasQueries) {
              const targetDeck = formattedDecks.find((d: DeckTab) => d.id === targetTab);
              if (targetDeck && targetDeck.queries && targetDeck.queries.length > 0) {
                // Use DB feed_mode (already seeded into localStorage above)
                const mode = targetDeck.feed_mode || getTabMode(targetDeck.id);
                router.push(buildDeckUrl(targetDeck.id, targetDeck.queries, mode));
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

  // Supabase realtime subscription for cross-device deck sync
  useEffect(() => {
    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;

    const setupRealtime = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      channel = supabase
        .channel('deck-sync')
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'decks',
            filter: `user_id=eq.${user.id}`,
          },
          (payload) => {
            const updated = payload.new as any;
            console.log(`[DeckTabs] Realtime update for deck ${updated.id}: feed_mode=${updated.feed_mode}`);

            // Update local deck state
            setDecks((prev) =>
              prev.map((d) =>
                d.id === updated.id
                  ? { ...d, feed_mode: updated.feed_mode || d.feed_mode }
                  : d
              )
            );

            // Sync localStorage
            if (updated.feed_mode) {
              setTabMode(updated.id, updated.feed_mode);
            }
          }
        )
        .subscribe();
    };

    setupRealtime();

    return () => {
      if (channel) {
        const supabase = createClient();
        supabase.removeChannel(channel);
      }
    };
  }, []);

  // Fetch entity counts for decks with entity queries
  useEffect(() => {
    const fetchEntityCounts = async () => {
      const entityTypes = ['author', 'topic', 'source', 'institution'];
      const entityPattern = new RegExp(`^(${entityTypes.join('|')}):(.+)$`);

      for (const deck of decks) {
        if (deck.id === 'new-deck' || deck.queries.length === 0) continue;

        const query = deck.queries[0];
        const match = query.match(entityPattern);

        if (match) {
          const [, type, id] = match;
          // Skip if already fetched (ref survives re-renders)
          if (fetchedEntityIdsRef.current.has(id)) continue;
          fetchedEntityIdsRef.current.add(id);

          try {
            const response = await fetch(`/api/entities/${type}/${id}`);
            if (response.ok) {
              const data = await response.json();
              setEntityCounts(prev => new Map(prev).set(id, data.worksCount));
            }
          } catch (error) {
            fetchedEntityIdsRef.current.delete(id); // allow retry on failure
            console.error(`[DeckTabs] Error fetching count for ${type}:${id}:`, error);
          }
        }
      }
    };

    if (decks.length > 1) { // More than just "New Deck"
      fetchEntityCounts();
    }
  }, [decks]); // eslint-disable-line react-hooks/exhaustive-deps

  // Helper to get entity count for a deck
  const getEntityCount = (deck: DeckTab): number | null => {
    if (deck.queries.length === 0) return null;
    const query = deck.queries[0];
    const match = query.match(/^(author|topic|source|institution):(.+)$/);
    if (match) {
      const [, , id] = match;
      return entityCounts.get(id) || null;
    }
    return null;
  };

  // Format number with K/M suffix
  const formatCount = (count: number): string => {
    if (count >= 1000000) return `${(count / 1000000).toFixed(1)}M`;
    if (count >= 1000) return `${(count / 1000).toFixed(1)}K`;
    return count.toString();
  };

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

  // Helper to normalize queries for comparison
  const normalizeQueries = (queries: string[]): string => {
    return [...queries].sort().map(q => q.trim().toLowerCase()).join('|');
  };

  // Find existing deck with matching query
  const findExistingDeckByQuery = (queries: string[]): DeckTab | undefined => {
    const normalizedNew = normalizeQueries(queries);
    return decks.find(deck =>
      deck.id !== 'new-deck' &&
      normalizeQueries(deck.queries) === normalizedNew
    );
  };

  const createDeckFromQueries =
    (deckId: string) => async (queries: string[], name?: string) => {
      // Check if an existing deck has the same query
      const existingDeck = findExistingDeckByQuery(queries);
      if (existingDeck) {
        console.log(`[DeckTabs] Found existing deck with same query: ${existingDeck.name}`);
        setActiveTab(existingDeck.id);
        setTabMode(existingDeck.id, 'new');
        // Persist to DB for cross-device sync
        fetch(`/api/decks/${existingDeck.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ feed_mode: 'new' }),
        }).catch((err) => console.error('[DeckTabs] Error saving feed_mode:', err));
        router.push(buildDeckUrl(existingDeck.id, existingDeck.queries, 'new'));
        return;
      }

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
              feed_mode: 'new',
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
              feed_mode: 'new',
            };

            // Insert before the last item (which is "New Deck")
            const updatedDecks = [...decks.slice(0, -1), newDeck, decks[decks.length - 1]];
            setDecks(updatedDecks);
          } else if (response.status === 403) {
            // Hit deck limit for free users
            setShowDeckLimitModal(true);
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

      // Allow React to render the new tab before navigating
      await new Promise(resolve => setTimeout(resolve, 0));

      // Navigate to deck page with queries, tab parameter, and default mode
      router.push(buildDeckUrl(finalDeckId, queries, 'new'));
    };

  // Create deck with a specific mode (for new deck tab with sorting dropdown)
  const createDeckFromQueriesWithMode =
    (deckId: string) => async (queries: string[], name?: string, mode: FeedMode = 'new') => {
      // Check if an existing deck has the same query
      const existingDeck = findExistingDeckByQuery(queries);
      if (existingDeck) {
        console.log(`[DeckTabs] Found existing deck with same query: ${existingDeck.name}`);
        setActiveTab(existingDeck.id);
        setTabMode(existingDeck.id, mode);
        // Persist to DB for cross-device sync
        fetch(`/api/decks/${existingDeck.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ feed_mode: mode }),
        }).catch((err) => console.error('[DeckTabs] Error saving feed_mode:', err));
        router.push(buildDeckUrl(existingDeck.id, existingDeck.queries, mode));
        return;
      }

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
              position: decks.length - 1,
              feed_mode: mode,
            }),
          });

          if (response.ok) {
            const { deck } = await response.json();
            finalDeckId = deck.id;

            const newDeck: DeckTab = {
              id: deck.id,
              name: deckName,
              queries,
              isNew: false,
              position: deck.position,
              feed_mode: mode,
            };

            const updatedDecks = [...decks.slice(0, -1), newDeck, decks[decks.length - 1]];
            setDecks(updatedDecks);
          } else if (response.status === 403) {
            setShowDeckLimitModal(true);
            return;
          }
        } catch (error) {
          console.error("Error creating deck:", error);
          return;
        }
      }

      setActiveTab(finalDeckId);

      // Save the mode preference for this deck
      setTabMode(finalDeckId, mode);

      // Allow React to render the new tab before navigating
      await new Promise(resolve => setTimeout(resolve, 0));

      // Navigate to deck page with queries, tab parameter, and selected mode
      router.push(buildDeckUrl(finalDeckId, queries, mode));
    };

  const activeDeck = decks.find((d) => d.id === activeTab);

  // Update browser tab title based on active deck
  useEffect(() => {
    if (activeTab === 'new-deck') {
      document.title = 'New Deck | PaperSwipe';
    } else if (activeDeck) {
      document.title = `Deck: ${activeDeck.name} | PaperSwipe`;
    }
  }, [activeTab, activeDeck]);

  // Separate sortable decks from "New Deck" tab
  const sortableDecks = decks.filter(d => d.id !== 'new-deck');
  const newDeckTab = decks.find(d => d.id === 'new-deck');

  // Handler for tab clicks (passed to SortableTab)
  const handleTabClick = (deck: DeckTab) => {
    setActiveTab(deck.id);
    // Use DB feed_mode (synced to localStorage on load), fall back to localStorage
    const mode = deck.feed_mode || getTabMode(deck.id);
    console.log(`[DeckTabs] Switching to tab ${deck.id}, mode: ${mode}`);
    router.push(buildDeckUrl(deck.id, deck.queries, mode));
  };

  return (
    <>
      {/* Tab Bar */}
      <div className="relative border-b border-gray-300 dark:border-gray-600 bg-gray-100 dark:bg-gray-800">
        <div className="container mx-auto px-2">
          <TooltipProvider delayDuration={300}>
            <div className="flex items-end gap-0 pt-1.5 overflow-x-auto [&::-webkit-scrollbar]:h-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-transparent [&:hover::-webkit-scrollbar-thumb]:bg-gray-300 dark:[&:hover::-webkit-scrollbar-thumb]:bg-gray-600">
              {/* Sortable Deck Tabs */}
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
              >
                <SortableContext
                  items={sortableDecks.map(d => d.id)}
                  strategy={horizontalListSortingStrategy}
                >
                  {sortableDecks.map((deck) => (
                    <SortableTab
                      key={deck.id}
                      deck={deck}
                      activeTab={activeTab}
                      editingDeckId={editingDeckId}
                      editingName={editingName}
                      editInputRef={editInputRef}
                      setEditingName={setEditingName}
                      saveRename={saveRename}
                      cancelEditing={cancelEditing}
                      startEditing={startEditing}
                      removeDeck={removeDeck}
                      onTabClick={handleTabClick}
                      getEntityCount={getEntityCount}
                      formatCount={formatCount}
                    />
                  ))}
                </SortableContext>
              </DndContext>

              {/* "New Deck" tab - always at end, not sortable */}
              {newDeckTab && (
                <button
                  onClick={() => handleTabClick(newDeckTab)}
                  className={`
                    relative group flex items-center gap-2 px-3 py-2 text-sm font-medium whitespace-nowrap
                    transition-all duration-150 border
                    ${
                      activeTab === 'new-deck'
                        ? "bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-600 border-b-white dark:border-b-gray-900 -mb-px z-10 text-gray-900 dark:text-gray-100"
                        : "bg-gray-50 dark:bg-gray-800/60 border-gray-200 dark:border-gray-700 border-b-gray-300 dark:border-b-gray-600 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700/60 hover:text-gray-700 dark:hover:text-gray-300"
                    }
                  `}
                >
                  <Plus className="w-4 h-4" />
                  <span>{newDeckTab.name}</span>
                </button>
              )}
            </div>
          </TooltipProvider>
        </div>
      </div>

      {/* Tab Content */}
      {activeDeck?.isNew && !hasQueries ? (
          <div className={`w-full max-w-4xl mx-auto px-4 py-8 ${pendingTag ? 'h-[calc(100vh-120px)] flex flex-col' : ''}`}>
            <div className={`bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6 ${pendingTag ? 'flex flex-col flex-1 min-h-0' : ''}`}>
                 {!pendingTag && (
                   <>
                     <h2 className="text-xl font-semibold mb-4 text-center">Create a New Deck</h2>
                     <p className="text-gray-500 text-center mb-6">
                        Search for authors, topics, journals, institutions, or keywords to build a custom feed of papers.
                     </p>
                   </>
                 )}

                 {/* Show preview results when a selection is made */}
                 {pendingTag && (
                   <div className="flex flex-col flex-1 min-h-0">
                     {/* Header with tag and create button */}
                     <div className="flex flex-wrap items-center gap-3 p-3 bg-gray-50 dark:bg-gray-900/50 rounded-t-lg border border-gray-200 dark:border-gray-700 border-b-0 flex-shrink-0">
                       {/* Tag badge with X button */}
                       <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium border ${getTagColor(pendingTag.type)}`}>
                         {(() => {
                           const TagIcon = getTagIcon(pendingTag.type);
                           return <TagIcon className="w-4 h-4" />;
                         })()}
                         <span className="truncate max-w-[200px]">{pendingTag.label}</span>
                         <button
                           onClick={clearPendingTag}
                           className="hover:bg-black/10 dark:hover:bg-white/10 rounded-full p-0.5 transition-colors"
                         >
                           <X className="w-3 h-3" />
                         </button>
                       </div>

                       {/* Total count badge */}
                       {previewTotalCount !== null && (
                         <span className="text-xs text-gray-500 bg-gray-100 dark:bg-gray-700 px-2 py-1 rounded-full">
                           {previewTotalCount >= 1000000
                             ? `${(previewTotalCount / 1000000).toFixed(1)}M papers`
                             : previewTotalCount >= 1000
                             ? `${(previewTotalCount / 1000).toFixed(1)}K papers`
                             : `${previewTotalCount} papers`}
                         </span>
                       )}

                       {/* Sorting dropdown */}
                       <div className="flex items-center gap-2">
                         <span className="text-xs text-gray-500">Sort by:</span>
                         <DropdownMenu>
                           <DropdownMenuTrigger asChild>
                             <Button
                               variant="outline"
                               size="sm"
                               className="h-8 gap-2 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700"
                             >
                               {(() => {
                                 const modes = getSortingModes(pendingTag.type);
                                 const currentModeConfig = modes.find(m => m.value === pendingMode) || modes[0];
                                 const ModeIcon = currentModeConfig.icon;
                                 return (
                                   <>
                                     <ModeIcon className="h-3.5 w-3.5 text-primary" />
                                     <span className="font-medium text-xs">{currentModeConfig.label}</span>
                                   </>
                                 );
                               })()}
                               <ChevronDown className="h-3 w-3 opacity-50" />
                             </Button>
                           </DropdownMenuTrigger>
                           <DropdownMenuContent align="start" className="w-[200px]">
                             {getSortingModes(pendingTag.type).map((modeConfig) => {
                               const Icon = modeConfig.icon;
                               return (
                                 <DropdownMenuItem
                                   key={modeConfig.value}
                                   onClick={() => handleModeChange(modeConfig.value)}
                                   className="flex items-center gap-2 py-2 cursor-pointer"
                                 >
                                   <Icon className={`h-4 w-4 ${pendingMode === modeConfig.value ? "text-primary" : "text-muted-foreground"}`} />
                                   <div className="flex flex-col">
                                     <span className={`text-sm ${pendingMode === modeConfig.value ? "font-semibold" : ""}`}>
                                       {modeConfig.label}
                                     </span>
                                     <span className="text-[10px] text-muted-foreground">
                                       {modeConfig.description}
                                     </span>
                                   </div>
                                   {pendingMode === modeConfig.value && (
                                     <span className="h-1.5 w-1.5 rounded-full bg-primary ml-auto" />
                                   )}
                                 </DropdownMenuItem>
                               );
                             })}
                           </DropdownMenuContent>
                         </DropdownMenu>
                       </div>

                       {/* Include seen papers checkbox */}
                       <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer select-none ml-auto">
                         <input
                           type="checkbox"
                           checked={includeSeenPapers}
                           onChange={(e) => setIncludeSeenPapers(e.target.checked)}
                           className="rounded border-gray-300 dark:border-gray-600 w-3.5 h-3.5"
                         />
                         Include seen
                       </label>

                       {/* Create deck button */}
                       <Button
                         onClick={createDeckWithPendingTag}
                         size="sm"
                         className="h-8 gap-2 bg-gradient-to-r from-slate-800 to-slate-700 hover:from-slate-700 hover:to-slate-600 text-white"
                       >
                         <Layers className="w-4 h-4" />
                         Create Deck
                       </Button>
                     </div>

                     {/* Preview results - expands to fill remaining space */}
                     <div className="border border-gray-200 dark:border-gray-700 rounded-b-lg bg-white dark:bg-gray-800 flex-1 overflow-y-auto min-h-0">
                       {isLoadingPreview ? (
                         <div className="divide-y divide-gray-100 dark:divide-gray-700">
                           {[...Array(5)].map((_, i) => (
                             <div key={i} className="p-3 animate-pulse">
                               <div className="flex items-start gap-2">
                                 <div className="h-4 w-4 rounded bg-gray-200 dark:bg-gray-700 flex-shrink-0 mt-0.5" />
                                 <div className="flex-1 space-y-2">
                                   <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-[90%]" />
                                   <div className="h-3 bg-gray-200 dark:bg-gray-700 rounded w-[60%]" />
                                   <div className="flex gap-2">
                                     <div className="h-5 w-16 bg-gray-200 dark:bg-gray-700 rounded-full" />
                                     <div className="h-5 w-12 bg-gray-200 dark:bg-gray-700 rounded-full" />
                                   </div>
                                 </div>
                               </div>
                             </div>
                           ))}
                         </div>
                       ) : previewResults.length > 0 ? (
                         <div className="divide-y divide-gray-100 dark:divide-gray-700">
                           {previewResults.map((paper, index) => {
                             const sourceName = paper.primary_location?.source?.display_name
                               || paper.primary_location?.raw_source_name
                               || paper.locations?.find((loc: any) => loc.source?.display_name || loc.raw_source_name)?.source?.display_name
                               || paper.locations?.find((loc: any) => loc.raw_source_name)?.raw_source_name;
                             let sourceColor = 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300';
                             if (sourceName) {
                               const lower = sourceName.toLowerCase();
                               if (lower.includes('arxiv')) sourceColor = 'bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300';
                               else if (lower.includes('biorxiv')) sourceColor = 'bg-orange-100 text-blue-700 dark:bg-orange-900/50 dark:text-blue-300';
                               else if (lower.includes('medrxiv')) sourceColor = 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300';
                               else if (lower.includes('nature')) sourceColor = 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300';
                               else if (lower.includes('science')) sourceColor = 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/50 dark:text-yellow-300';
                               else if (lower.includes('ieee') || lower.includes('cvpr') || lower.includes('iccv') || lower.includes('eccv') || lower.includes('icml') || lower.includes('neurips') || lower.includes('nips') || lower.includes('iclr') || lower.includes('aaai') || lower.includes('acl')) sourceColor = 'bg-violet-100 text-violet-700 dark:bg-violet-900/50 dark:text-violet-300';
                               else if (lower.includes('plos')) sourceColor = 'bg-teal-100 text-teal-700 dark:bg-teal-900/50 dark:text-teal-300';
                               else if (lower.includes('cell')) sourceColor = 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/50 dark:text-cyan-300';
                               else if (lower.includes('lancet') || lower.includes('bmj') || lower.includes('jama')) sourceColor = 'bg-pink-100 text-pink-700 dark:bg-pink-900/50 dark:text-pink-300';
                             }
                             const citationCount = paper.citedByCount || paper.cited_by_count;
                             return (
                             <div
                               key={paper.id || index}
                               className="p-3 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors cursor-pointer"
                               onClick={() => {
                                 const shortId = (paper.id || '').replace('https://openalex.org/', '');
                                 if (shortId) window.open(`/paper/${shortId}`, '_blank', 'noopener,noreferrer');
                               }}
                             >
                               <h4 className="text-sm font-medium text-gray-900 dark:text-gray-100 line-clamp-2 mb-1">
                                 {paper.title}
                               </h4>
                               {sourceName && (
                                 <div className={`inline-block px-2.5 py-0.5 mb-1.5 rounded-full text-[11px] font-medium truncate max-w-full ${sourceColor}`} title={sourceName}>
                                   {sourceName}
                                 </div>
                               )}
                               <div className="flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400">
                                 {/* Authors */}
                                 {paper.authorships?.length > 0 ? (
                                   <span className="truncate max-w-[200px]">
                                     {paper.authorships.slice(0, 2).map((a: any) => a.author?.display_name || a.display_name).join(', ')}
                                     {paper.authorships.length > 2 && ` +${paper.authorships.length - 2}`}
                                   </span>
                                 ) : paper.authors?.length > 0 && (
                                   <span className="truncate max-w-[200px]">
                                     {paper.authors.slice(0, 2).map((a: any) => a.name || a.display_name).join(', ')}
                                     {paper.authors.length > 2 && ` +${paper.authors.length - 2}`}
                                   </span>
                                 )}
                                 {/* Year */}
                                 {(paper.publicationYear || paper.publication_year) && (
                                   <span className="flex-shrink-0">
                                     {paper.publicationYear || paper.publication_year}
                                   </span>
                                 )}
                                 {/* Citations */}
                                 {citationCount > 0 && (
                                   <span className="flex-shrink-0 flex items-center gap-1">
                                     <Quote className="w-3 h-3" />
                                     {citationCount >= 1000
                                       ? `${(citationCount / 1000).toFixed(1).replace(/\.0$/, '')}k`
                                       : citationCount}
                                   </span>
                                 )}
                               </div>
                             </div>
                             );
                           })}
                         </div>
                       ) : (
                         <div className="flex items-center justify-center py-12">
                           <span className="text-sm text-gray-500">No papers found</span>
                         </div>
                       )}
                     </div>
                   </div>
                 )}

                 {/* Only show search bar when no tag is selected */}
                 {!pendingTag && (
                   <>
                     <SmartSearchInput
                        variant="hero"
                        singleSelectMode={true}
                        onSearch={handleTagSelect}
                     />
                     <div className="mt-6 text-center text-sm text-gray-400 dark:text-gray-500">
                       <p className="mb-2">Try searching for:</p>
                       <div className="flex flex-wrap justify-center gap-2">
                         <span className="px-2 py-1 bg-gray-100 dark:bg-gray-700/50 rounded text-gray-500 dark:text-gray-400">"Geoffrey Hinton"</span>
                         <span className="px-2 py-1 bg-gray-100 dark:bg-gray-700/50 rounded text-gray-500 dark:text-gray-400">"machine learning"</span>
                         <span className="px-2 py-1 bg-gray-100 dark:bg-gray-700/50 rounded text-gray-500 dark:text-gray-400">"Nature"</span>
                         <span className="px-2 py-1 bg-gray-100 dark:bg-gray-700/50 rounded text-gray-500 dark:text-gray-400">"MIT"</span>
                       </div>
                     </div>
                   </>
                 )}
            </div>
          </div>
      ) : null}

      <DeckLimitModal
        open={showDeckLimitModal}
        onClose={() => setShowDeckLimitModal(false)}
      />
    </>
  );
}
