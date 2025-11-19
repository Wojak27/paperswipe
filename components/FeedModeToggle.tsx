"use client";

import { useFeedMode, FeedMode } from "@/hooks/useFeedMode";
import { Sparkles, TrendingUp, Clock } from "lucide-react";
import { Button } from "./ui/button";
import { useAuthStore } from "@/lib/store";

interface FeedModeToggleProps {
  className?: string;
  onModeChange?: (mode: FeedMode) => void;
  onRecommendedClick?: () => void;
  isRecommendedActive?: boolean;
}

export default function FeedModeToggle({
  className,
  onModeChange,
  onRecommendedClick,
  isRecommendedActive = false,
}: FeedModeToggleProps) {
  const { mode, setMode, loading, isPro } = useFeedMode();
  const { isAuthenticated } = useAuthStore();

  const handleModeChange = async (newMode: FeedMode) => {
    // Special handling for RECOMMENDED mode
    if (newMode === "relevant") {
      // Trigger the modal flow (handled by parent component)
      if (onRecommendedClick) {
        onRecommendedClick();
      }
      return;
    }

    const success = await setMode(newMode);
    if (success && onModeChange) {
      onModeChange(newMode);
    }
  };

  if (loading) {
    return (
      <div className={`flex items-center gap-2 ${className || ""}`}>
        <div className="h-8 w-48 bg-muted/20 animate-pulse rounded-lg" />
      </div>
    );
  }

  const modes = [
    {
      value: "new" as FeedMode,
      label: "New",
      icon: Clock,
      description: "Latest submissions from arXiv",
      available: true,
      proOnly: false,
    },
    {
      value: "relevant" as FeedMode,
      label: "Related",
      icon: TrendingUp,
      description: "Papers related to your research interests",
      available: isAuthenticated,
      requiresAuth: true,
      proOnly: false,
    },
  ];

  return (
    <div className={`flex items-center gap-2 ${className || ""}`}>
      <div className="flex items-center bg-muted/20 rounded-lg p-1">
        {modes.map((modeConfig) => {
          const Icon = modeConfig.icon;
          // Show "Recommended" as active if isRecommendedActive is true, otherwise use mode
          const isActive =
            modeConfig.value === "relevant"
              ? isRecommendedActive
              : !isRecommendedActive && mode === modeConfig.value;
          const isDisabled = !modeConfig.available;

          return (
            <button
              key={modeConfig.value}
              onClick={() => {
                if (!isDisabled) {
                  handleModeChange(modeConfig.value);
                }
              }}
              disabled={isDisabled}
              className={`
                relative px-3 py-1.5 rounded-md text-xs font-semibold transition-all
                flex items-center gap-1.5
                ${
                  isActive
                    ? "bg-background shadow-md text-foreground border-2 border-primary/20 ring-1 ring-primary/10"
                    : "text-muted-foreground hover:text-foreground hover:bg-background/50"
                }
                ${
                  isDisabled
                    ? "opacity-50 cursor-not-allowed"
                    : "cursor-pointer"
                }
              `}
              title={
                isDisabled
                  ? modeConfig.proOnly
                    ? `${modeConfig.description} (Pro only)`
                    : `${modeConfig.description} (Sign in required)`
                  : modeConfig.description
              }
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{modeConfig.label}</span>
              {modeConfig.proOnly && !isPro && (
                <span className="text-[10px] px-1 py-0.5 bg-gradient-to-r from-indigo-500 to-purple-500 text-white rounded-full font-semibold hidden sm:inline">
                  PRO
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
