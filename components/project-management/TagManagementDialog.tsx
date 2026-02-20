'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, Trash2, Plus, Smile } from 'lucide-react';
import type { Tag } from '@/hooks/useTags';

const EMOJI_PICKS = [
  '📌', '⭐', '🔥', '💡', '📝', '🧪', '🔬', '📊',
  '🧠', '💻', '🎯', '✅', '❌', '⚠️', '🏷️', '📎',
  '🚀', '💎', '🌟', '📚', '🔗', '🎓', '🤖', '🧬',
];

const COLOR_PALETTE = [
  '#ef4444', '#f97316', '#eab308', '#22c55e',
  '#14b8a6', '#3b82f6', '#6366f1', '#8b5cf6',
  '#ec4899', '#f43f5e', '#78716c', '#1e293b',
];

interface SortableTagRowProps {
  tag: Tag;
  onDelete: (id: string) => void;
  onColorChange: (id: string, color: string) => void;
}

function SortableTagRow({ tag, onDelete, onColorChange }: SortableTagRowProps) {
  const [showColors, setShowColors] = useState(false);

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: tag.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 10 : 0,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      className={`flex items-center gap-2 p-2 rounded-md border bg-background ${
        isDragging ? 'shadow-lg' : ''
      }`}
    >
      <span
        {...listeners}
        className="cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground transition-colors"
      >
        <GripVertical className="h-4 w-4" />
      </span>

      <div className="relative">
        <button
          className="w-5 h-5 rounded-full border border-border flex-shrink-0"
          style={{ backgroundColor: tag.color }}
          onClick={() => setShowColors(!showColors)}
          title="Change color"
        />
        {showColors && (
          <div className="absolute top-7 left-0 z-50 bg-background border rounded-lg p-2 shadow-lg grid grid-cols-4 gap-1.5">
            {COLOR_PALETTE.map((color) => (
              <button
                key={color}
                className={`w-6 h-6 rounded-full border-2 transition-transform hover:scale-110 ${
                  tag.color === color ? 'border-foreground scale-110' : 'border-transparent'
                }`}
                style={{ backgroundColor: color }}
                onClick={() => {
                  onColorChange(tag.id, color);
                  setShowColors(false);
                }}
              />
            ))}
          </div>
        )}
      </div>

      <span className="flex-1 text-sm truncate">{tag.name}</span>

      {tag.is_default ? (
        <span className="text-[10px] text-muted-foreground px-1.5 py-0.5 bg-muted rounded">
          Default
        </span>
      ) : (
        <button
          onClick={() => onDelete(tag.id)}
          className="text-muted-foreground hover:text-destructive transition-colors p-1"
          title="Delete tag"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

interface TagManagementDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tags: Tag[];
  onCreateTag: (name: string, color: string) => Promise<Tag>;
  onUpdateTag: (id: string, updates: { name?: string; color?: string }) => Promise<void>;
  onDeleteTag: (id: string) => Promise<void>;
  onReorder: (reordered: Tag[]) => Promise<void>;
}

export default function TagManagementDialog({
  open,
  onOpenChange,
  tags,
  onCreateTag,
  onUpdateTag,
  onDeleteTag,
  onReorder,
}: TagManagementDialogProps) {
  const [newTagName, setNewTagName] = useState('');
  const [newTagColor, setNewTagColor] = useState('#3b82f6');
  const [showNewColorPicker, setShowNewColorPicker] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = tags.findIndex(t => t.id === active.id);
    const newIndex = tags.findIndex(t => t.id === over.id);

    if (oldIndex !== -1 && newIndex !== -1) {
      const reordered = arrayMove(tags, oldIndex, newIndex).map((t, i) => ({
        ...t,
        priority: i,
      }));
      onReorder(reordered);
    }
  };

  const handleCreate = async () => {
    if (!newTagName.trim()) return;
    setError('');
    setCreating(true);
    try {
      await onCreateTag(newTagName.trim(), newTagColor);
      setNewTagName('');
      setNewTagColor('#3b82f6');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create tag');
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await onDeleteTag(id);
    } catch (err) {
      console.error('Failed to delete tag:', err);
    }
  };

  const handleColorChange = async (id: string, color: string) => {
    try {
      await onUpdateTag(id, { color });
    } catch (err) {
      console.error('Failed to update tag color:', err);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Manage Tags</DialogTitle>
          <DialogDescription>
            Create, reorder, and manage your tags. Drag to set priority.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 mt-2">
          {/* Tag list with drag-to-reorder */}
          <div className="space-y-1.5 max-h-[300px] overflow-y-auto">
            {tags.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">No tags yet</p>
            ) : (
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
              >
                <SortableContext
                  items={tags.map(t => t.id)}
                  strategy={verticalListSortingStrategy}
                >
                  {tags.map((tag) => (
                    <SortableTagRow
                      key={tag.id}
                      tag={tag}
                      onDelete={handleDelete}
                      onColorChange={handleColorChange}
                    />
                  ))}
                </SortableContext>
              </DndContext>
            )}
          </div>

          {/* Create new tag form */}
          <div className="border-t pt-3 space-y-2">
            <div className="flex items-center gap-2">
              <div className="relative">
                <button
                  className="w-7 h-7 rounded-full border border-border flex-shrink-0"
                  style={{ backgroundColor: newTagColor }}
                  onClick={() => setShowNewColorPicker(!showNewColorPicker)}
                  title="Pick color"
                />
                {showNewColorPicker && (
                  <div className="absolute bottom-9 left-0 z-50 bg-background border rounded-lg p-2 shadow-lg grid grid-cols-4 gap-1.5">
                    {COLOR_PALETTE.map((color) => (
                      <button
                        key={color}
                        className={`w-6 h-6 rounded-full border-2 transition-transform hover:scale-110 ${
                          newTagColor === color ? 'border-foreground scale-110' : 'border-transparent'
                        }`}
                        style={{ backgroundColor: color }}
                        onClick={() => {
                          setNewTagColor(color);
                          setShowNewColorPicker(false);
                        }}
                      />
                    ))}
                  </div>
                )}
              </div>
              <div className="flex-1 relative flex items-center">
                <div className="relative">
                  <button
                    type="button"
                    className="absolute left-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-muted-foreground hover:text-foreground transition-colors"
                    onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                    title="Add emoji"
                  >
                    <Smile className="h-4 w-4" />
                  </button>
                  {showEmojiPicker && (
                    <div className="absolute bottom-9 left-0 z-50 bg-background border rounded-lg p-2 shadow-lg grid grid-cols-8 gap-1 w-[220px]">
                      {EMOJI_PICKS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          className="w-6 h-6 flex items-center justify-center text-base hover:bg-muted rounded transition-colors"
                          onClick={() => {
                            setNewTagName(prev => emoji + ' ' + prev);
                            setShowEmojiPicker(false);
                          }}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <input
                  type="text"
                  value={newTagName}
                  onChange={(e) => setNewTagName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCreate();
                  }}
                  placeholder="New tag name..."
                  className="w-full h-8 pl-8 pr-3 text-sm border rounded-md bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>
              <Button
                size="sm"
                onClick={handleCreate}
                disabled={creating || !newTagName.trim()}
                className="h-8 gap-1"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </Button>
            </div>
            {error && (
              <p className="text-xs text-destructive">{error}</p>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
