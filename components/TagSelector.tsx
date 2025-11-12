'use client';

import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Checkbox } from './ui/checkbox';
import { Label } from './ui/label';
import { useToast } from './ui/toast';
import { UserTag, TAG_COLORS, TagColorName } from '@/lib/types/tags';
import { Loader2, Plus, Tag as TagIcon } from 'lucide-react';
import TagChip from './TagChip';

interface TagSelectorProps {
  open: boolean;
  onClose: () => void;
  onTagsSaved?: (updatedTags: UserTag[]) => void;
  paperId: string;
  paperTitle: string;
}

export default function TagSelector({
  open,
  onClose,
  onTagsSaved,
  paperId,
  paperTitle,
}: TagSelectorProps) {
  const [allTags, setAllTags] = useState<UserTag[]>([]);
  const [paperTags, setPaperTags] = useState<UserTag[]>([]);
  const [selectedTagIds, setSelectedTagIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showNewTagInput, setShowNewTagInput] = useState(false);
  const [newTagName, setNewTagName] = useState('');
  const [newTagColor, setNewTagColor] = useState<string>(TAG_COLORS.blue);
  const [creating, setCreating] = useState(false);
  const { showToast } = useToast();

  // Fetch all user tags and current paper tags
  useEffect(() => {
    if (open) {
      fetchTags();
      fetchPaperTags();
    }
  }, [open, paperId]);

  const fetchTags = async () => {
    try {
      setLoading(true);
      const response = await fetch('/api/tags');
      if (response.ok) {
        const data = await response.json();
        setAllTags(data.tags || []);
      }
    } catch (error) {
      console.error('Error fetching tags:', error);
      showToast({ message: 'Failed to load tags', type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const fetchPaperTags = async () => {
    try {
      const response = await fetch(`/api/papers/${paperId}/tags`);
      if (response.ok) {
        const data = await response.json();
        setPaperTags(data.tags || []);
        setSelectedTagIds(new Set(data.tags?.map((t: UserTag) => t.id) || []));
      }
    } catch (error) {
      console.error('Error fetching paper tags:', error);
    }
  };

  const handleToggleTag = (tagId: string) => {
    setSelectedTagIds(prev => {
      const next = new Set(prev);
      if (next.has(tagId)) {
        next.delete(tagId);
      } else {
        next.add(tagId);
      }
      return next;
    });
  };

  const handleCreateTag = async () => {
    if (!newTagName.trim()) {
      showToast({ message: 'Tag name is required', type: 'error' });
      return;
    }

    try {
      setCreating(true);
      const response = await fetch('/api/tags', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newTagName.trim(),
          color: newTagColor,
          tag_type: 'custom',
        }),
      });

      if (response.ok) {
        const data = await response.json();
        const newTag = data.tag;

        // Add to list and select it
        setAllTags(prev => [...prev, newTag]);
        setSelectedTagIds(prev => new Set([...prev, newTag.id]));

        // Reset form
        setNewTagName('');
        setNewTagColor(TAG_COLORS.blue);
        setShowNewTagInput(false);

        showToast({ message: 'Tag created', type: 'success' });
      } else {
        const error = await response.json();
        showToast({ message: error.error || 'Failed to create tag', type: 'error' });
      }
    } catch (error) {
      console.error('Error creating tag:', error);
      showToast({ message: 'Failed to create tag', type: 'error' });
    } finally {
      setCreating(false);
    }
  };

  const handleSave = async () => {
    try {
      setSaving(true);

      // Determine which tags to add and which to remove
      const currentTagIds = new Set(paperTags.map(t => t.id));
      const toAdd = Array.from(selectedTagIds).filter(id => !currentTagIds.has(id));
      const toRemove = Array.from(currentTagIds).filter(id => !selectedTagIds.has(id));

      // Add tags
      if (toAdd.length > 0) {
        const addResponse = await fetch(`/api/papers/${paperId}/tags`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tagIds: toAdd }),
        });

        if (!addResponse.ok) {
          throw new Error('Failed to add tags');
        }
      }

      // Remove tags
      if (toRemove.length > 0) {
        const removeResponse = await fetch(`/api/papers/${paperId}/tags`, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tagIds: toRemove }),
        });

        if (!removeResponse.ok) {
          throw new Error('Failed to remove tags');
        }
      }

      showToast({
        message: 'Tags updated successfully',
        type: 'success',
      });

      // Fetch the updated tags from the server
      if (onTagsSaved) {
        const response = await fetch(`/api/papers/${paperId}/tags`);
        if (response.ok) {
          const { tags } = await response.json();
          onTagsSaved(tags);
        }
      }

      onClose();
    } catch (error) {
      console.error('Error saving tags:', error);
      showToast({ message: 'Failed to save tags', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  // Group tags by type
  const customTags = allTags.filter(t => t.tag_type === 'custom');
  const defaultTags = allTags.filter(t => t.tag_type === 'default');
  const categoryTags = allTags.filter(t => t.tag_type === 'category');

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Manage Tags</DialogTitle>
          <DialogDescription className="line-clamp-2">
            {paperTitle}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <>
              {/* Current tags preview */}
              {selectedTagIds.size > 0 && (
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Selected Tags</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {allTags
                      .filter(t => selectedTagIds.has(t.id))
                      .map(tag => (
                        <TagChip
                          key={tag.id}
                          tag={tag}
                          size="sm"
                          onRemove={() => handleToggleTag(tag.id)}
                        />
                      ))}
                  </div>
                </div>
              )}

              {/* Default Tags */}
              {defaultTags.length > 0 && (
                <div className="space-y-2">
                  <Label className="text-sm font-medium flex items-center gap-2">
                    <span className="text-yellow-600">★</span> Default Tags
                  </Label>
                  <div className="grid grid-cols-2 gap-2">
                    {defaultTags.map(tag => (
                      <div key={tag.id} className="flex items-center space-x-2">
                        <Checkbox
                          id={`tag-${tag.id}`}
                          checked={selectedTagIds.has(tag.id)}
                          onCheckedChange={() => handleToggleTag(tag.id)}
                        />
                        <label
                          htmlFor={`tag-${tag.id}`}
                          className="flex items-center gap-1.5 cursor-pointer"
                        >
                          <span
                            className="h-3 w-3 rounded-full"
                            style={{ backgroundColor: tag.color }}
                          />
                          <span className="text-sm">{tag.name}</span>
                        </label>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Custom Tags */}
              {customTags.length > 0 && (
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Custom Tags</Label>
                  <div className="grid grid-cols-2 gap-2">
                    {customTags.map(tag => (
                      <div key={tag.id} className="flex items-center space-x-2">
                        <Checkbox
                          id={`tag-${tag.id}`}
                          checked={selectedTagIds.has(tag.id)}
                          onCheckedChange={() => handleToggleTag(tag.id)}
                        />
                        <label
                          htmlFor={`tag-${tag.id}`}
                          className="flex items-center gap-1.5 cursor-pointer"
                        >
                          <span
                            className="h-3 w-3 rounded-full"
                            style={{ backgroundColor: tag.color }}
                          />
                          <span className="text-sm">{tag.name}</span>
                        </label>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Category Tags (read-only, auto-assigned) */}
              {categoryTags.length > 0 && (
                <div className="space-y-2">
                  <Label className="text-sm font-medium flex items-center gap-2">
                    📁 Categories
                    <span className="text-xs text-muted-foreground font-normal">
                      (auto-assigned from arXiv)
                    </span>
                  </Label>
                  <div className="flex flex-wrap gap-1.5">
                    {categoryTags.map(tag => (
                      <TagChip key={tag.id} tag={tag} size="sm" />
                    ))}
                  </div>
                </div>
              )}

              {/* Create new tag */}
              {!showNewTagInput ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowNewTagInput(true)}
                  className="w-full"
                >
                  <Plus className="h-4 w-4 mr-1" />
                  Create New Tag
                </Button>
              ) : (
                <div className="space-y-3 p-4 border rounded-lg bg-accent/50">
                  <Label className="text-sm font-medium">Create New Tag</Label>
                  <Input
                    placeholder="Tag name"
                    value={newTagName}
                    onChange={(e) => setNewTagName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleCreateTag();
                      if (e.key === 'Escape') setShowNewTagInput(false);
                    }}
                  />
                  <div className="space-y-2">
                    <Label className="text-xs">Color</Label>
                    <div className="flex gap-2 flex-wrap">
                      {Object.entries(TAG_COLORS).map(([name, hex]) => (
                        <button
                          key={name}
                          type="button"
                          onClick={() => setNewTagColor(hex)}
                          className={`h-8 w-8 rounded-full border-2 transition-all ${
                            newTagColor === hex
                              ? 'border-primary scale-110'
                              : 'border-transparent hover:scale-105'
                          }`}
                          style={{ backgroundColor: hex }}
                          title={name}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      onClick={handleCreateTag}
                      disabled={creating || !newTagName.trim()}
                      size="sm"
                      className="flex-1"
                    >
                      {creating ? (
                        <>
                          <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                          Creating...
                        </>
                      ) : (
                        <>
                          <Plus className="h-4 w-4 mr-1" />
                          Create
                        </>
                      )}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setShowNewTagInput(false);
                        setNewTagName('');
                        setNewTagColor(TAG_COLORS.blue);
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer actions */}
        <div className="flex justify-end gap-2 pt-4 border-t">
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={saving || loading}>
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                Saving...
              </>
            ) : (
              'Save Changes'
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
