'use client';

import { useState, useRef } from 'react';
import { X, Plus, GripVertical } from 'lucide-react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  horizontalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { usePaperTabsStore, PaperTab } from '@/lib/paperTabsStore';

interface SortableTabProps {
  tab: PaperTab;
  isActive: boolean;
  onSelect: () => void;
  onClose: () => void;
}

function SortableTab({ tab, isActive, onSelect, onClose }: SortableTabProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: tab.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 10 : 0,
  };

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div
          ref={setNodeRef}
          style={style}
          {...attributes}
          className={`
            group relative flex items-center gap-1 px-3 py-1.5 text-sm rounded-t-md
            border-b-2 cursor-pointer transition-all
            ${isActive
              ? 'bg-background border-primary text-foreground'
              : 'bg-muted/50 border-transparent text-muted-foreground hover:bg-muted hover:text-foreground'
            }
            ${isDragging ? 'shadow-lg' : ''}
          `}
        >
          {/* Drag handle */}
          <span
            {...listeners}
            className="cursor-grab active:cursor-grabbing opacity-0 group-hover:opacity-50 hover:!opacity-100 transition-opacity"
          >
            <GripVertical className="h-3 w-3" />
          </span>

          {/* Tab title */}
          <span
            onClick={onSelect}
            className="truncate max-w-[120px] cursor-pointer"
          >
            {tab.title}
          </span>

          {/* Close button */}
          <button
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            className="opacity-0 group-hover:opacity-100 hover:bg-destructive/20 rounded p-0.5 transition-opacity"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      </TooltipTrigger>
      <TooltipContent side="bottom" className="max-w-[300px]">
        <p className="text-xs">{tab.title}</p>
      </TooltipContent>
    </Tooltip>
  );
}

interface PaperTabBarProps {
  projectId: string;
  onSelectPaper: (paperId: string) => void;
  onAddTab?: () => void;
  className?: string;
}

export default function PaperTabBar({
  projectId,
  onSelectPaper,
  onAddTab,
  className = '',
}: PaperTabBarProps) {
  const {
    getTabs,
    getActiveTabId,
    setActiveTab,
    removeTab,
    reorderTabs,
  } = usePaperTabsStore();

  const tabs = getTabs(projectId);
  const activeTabId = getActiveTabId(projectId);

  // Drag-drop sensors with activation constraint to distinguish click from drag
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;

    if (!over || active.id === over.id) {
      return;
    }

    const oldIndex = tabs.findIndex(t => t.id === active.id);
    const newIndex = tabs.findIndex(t => t.id === over.id);

    if (oldIndex !== -1 && newIndex !== -1) {
      reorderTabs(projectId, oldIndex, newIndex);
    }
  };

  const handleTabSelect = (tab: PaperTab) => {
    setActiveTab(projectId, tab.id);
    onSelectPaper(tab.paperId);
  };

  const handleTabClose = (tabId: string) => {
    const closingTab = tabs.find(t => t.id === tabId);
    removeTab(projectId, tabId);

    // If we closed the active tab and there are remaining tabs,
    // the store will auto-select an adjacent tab
    // We need to notify the parent of the new selection
    const newActiveId = getActiveTabId(projectId);
    if (newActiveId) {
      const newActiveTab = tabs.find(t => t.id === newActiveId);
      if (newActiveTab && newActiveTab.id !== tabId) {
        onSelectPaper(newActiveTab.paperId);
      }
    }
  };

  // Don't render if no tabs
  if (tabs.length === 0) {
    return null;
  }

  return (
    <div className={`flex items-center gap-1 border-b bg-muted/30 px-2 overflow-x-auto ${className}`}>
      <TooltipProvider delayDuration={300}>
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={tabs.map(t => t.id)}
            strategy={horizontalListSortingStrategy}
          >
            {tabs.map((tab) => (
              <SortableTab
                key={tab.id}
                tab={tab}
                isActive={activeTabId === tab.id}
                onSelect={() => handleTabSelect(tab)}
                onClose={() => handleTabClose(tab.id)}
              />
            ))}
          </SortableContext>
        </DndContext>

        {/* Add tab button */}
        {onAddTab && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 w-7 p-0 flex-shrink-0"
                onClick={onAddTab}
              >
                <Plus className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">
              <p>Open another paper</p>
            </TooltipContent>
          </Tooltip>
        )}
      </TooltipProvider>
    </div>
  );
}
