"use client";

import { useFeedMode, FeedMode } from "@/hooks/useFeedMode";
import { TrendingUp, Clock, Zap } from "lucide-react";

interface FeedModeToggleProps {
  className?: string;
  onModeChange?: (mode: FeedMode) => void;
}

export default function FeedModeToggle({
  className,
  onModeChange,
}: FeedModeToggleProps) {
  const { mode, setMode, loading, isPro } = useFeedMode();

  const handleModeChange = async (newMode: FeedMode) => {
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
      label: "Newest",
      icon: Clock,
      description: "Latest paper submissions",
      available: true,
      proOnly: false,
    },
    {
      value: "relevant" as FeedMode,
      label: "Citations",
      icon: Zap,
      description: "Most cited papers in your field",
      available: true,
      proOnly: false,
    },
  ];

  return (
    <div className={`flex items-center gap-2 ${className || ""}`}>
      <span className="text-xs font-semibold text-muted-foreground">Sorting:</span>
      <div className="flex items-center bg-muted/20 rounded-lg p-1">
        {modes.map((modeConfig) => {
          const Icon = modeConfig.icon;
          const isActive = mode === modeConfig.value;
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
