"use client";

import { useFeedMode, FeedMode } from "@/hooks/useFeedMode";
import { Clock, Quote, ChevronDown, Lock, BookOpen, Share2, Sparkles } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";

interface FeedModeToggleProps {
  className?: string;
  onModeChange?: (mode: FeedMode) => void;
  onCreateNewDeck?: (mode: FeedMode) => void;
  currentPaperId?: string;
}

export default function FeedModeToggle({
  className,
  onModeChange,
  onCreateNewDeck,
  currentPaperId,
}: FeedModeToggleProps) {
  const { mode, setMode, loading, isPro } = useFeedMode();

  const handleModeChange = async (newMode: FeedMode) => {
    // Ignore click on current mode
    if (newMode === mode) return;

    // If selecting related/references but no paper context, ignore
    if ((newMode === 'related' || newMode === 'references') && !currentPaperId) {
       return;
    }

    // For related/references, always create a new deck (different query needed)
    if ((newMode === 'related' || newMode === 'references') && onCreateNewDeck) {
      onCreateNewDeck(newMode);
      return;
    }

    // For sorting modes (new/relevant/citations), change sorting within the current deck
    if (onModeChange) {
      onModeChange(newMode);
      return;
    }

    // Fallback: create new deck if no onModeChange handler
    if (onCreateNewDeck) {
      onCreateNewDeck(newMode);
      return;
    }

    // No callbacks provided, just update the mode directly
    await setMode(newMode);
  };

  if (loading) {
    return (
      <div className={`flex items-center gap-2 ${className || ""}`}>
        <div className="h-8 w-32 bg-muted/20 animate-pulse rounded-lg" />
      </div>
    );
  }

  const sortModes = [
    {
      value: "new" as FeedMode,
      label: "Newest",
      icon: Clock,
      description: "Latest paper submissions",
      available: true,
      proOnly: false,
    },
    {
      value: "relevant" as FeedMode,
      label: "Relevance",
      icon: Sparkles,
      description: "Most relevant papers for your query",
      available: true,
      proOnly: false,
    },
    {
      value: "citations" as FeedMode,
      label: "Citations",
      icon: Quote,
      description: "Most cited papers in your field",
      available: true,
      proOnly: false,
    },
  ];

  const exploreModes = [
    {
      value: "related" as FeedMode,
      label: "Related",
      icon: Share2,
      description: "Papers similar to the current one",
      available: !!currentPaperId,
      proOnly: false,
    },
    {
      value: "references" as FeedMode,
      label: "References",
      icon: BookOpen,
      description: "Papers referenced by the current one",
      available: !!currentPaperId,
      proOnly: false,
    },
  ];

  const allModes = [...sortModes, ...exploreModes];
  const currentMode = allModes.find((m) => m.value === mode) || sortModes[0];

  const renderModeItem = (modeConfig: typeof sortModes[0]) => {
    const Icon = modeConfig.icon;
    const isDisabled = !modeConfig.available && !modeConfig.proOnly;

    return (
      <DropdownMenuItem
        key={modeConfig.value}
        disabled={isDisabled}
        onClick={() => handleModeChange(modeConfig.value)}
        className="flex flex-col items-start gap-1 py-2 cursor-pointer focus:bg-primary/5"
      >
        <div className="flex items-center gap-2 w-full">
          <Icon className={`h-4 w-4 ${mode === modeConfig.value ? "text-primary" : "text-muted-foreground"}`} />
          <span className={`font-semibold text-sm ${mode === modeConfig.value ? "text-foreground" : "text-muted-foreground"}`}>
            {modeConfig.label}
          </span>
          {modeConfig.proOnly && !isPro && <Lock className="h-3 w-3 ml-auto text-muted-foreground" />}
          {mode === modeConfig.value && (
            <span className="h-1.5 w-1.5 rounded-full bg-primary ml-auto" />
          )}
        </div>
        <span className="text-[10px] text-muted-foreground pl-6">
          {isDisabled ? "Select a paper first" : modeConfig.description}
        </span>
      </DropdownMenuItem>
    );
  };

  return (
    <div className={`flex items-center gap-2 ${className || ""}`}>
      <span className="text-xs font-semibold text-muted-foreground hidden sm:inline">Sorting:</span>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-2 bg-muted/20 border-muted-foreground/10 hover:bg-muted/30 transition-colors"
          >
            <currentMode.icon className="h-3.5 w-3.5 text-primary" />
            <span className="font-semibold text-xs">{currentMode.label}</span>
            <ChevronDown className="h-3 w-3 opacity-50" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-[240px]">
          <DropdownMenuLabel>Sort by</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {sortModes.map(renderModeItem)}

          <DropdownMenuSeparator />
          <DropdownMenuLabel>Explore from current paper</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {exploreModes.map(renderModeItem)}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
