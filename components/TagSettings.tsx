'use client';

import { useState, useEffect } from 'react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from './ui/sheet';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { useToast } from './ui/toast';
import { UserTag, TAG_COLORS, TagColorName } from '@/lib/types/tags';
import { Loader2, Plus, Pencil, Trash2, X } from 'lucide-react';
import TagChip from './TagChip';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from './ui/alert-dialog';

interface TagSettingsProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function TagSettings({ open, onOpenChange }: TagSettingsProps) {
  const [tags, setTags] = useState<UserTag[]>([]);
  const [loading, setLoading] = useState(false);
  const [editingTag, setEditingTag] = useState<UserTag | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState('');
  const [newTagName, setNewTagName] = useState('');
  const [newTagColor, setNewTagColor] = useState<string>(TAG_COLORS.blue);
  const [saving, setSaving] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<UserTag | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    if (open) {
      fetchTags();
    }
  }, [open]);

  const fetchTags = async () => {
    try {
      setLoading(true);
      const response = await fetch('/api/tags');
      if (response.ok) {
        const data = await response.json();
        setTags(data.tags || []);
      }
    } catch (error) {
      console.error('Error fetching tags:', error);
      showToast({ message: 'Failed to load tags', type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleCreateTag = async () => {
    if (!newTagName.trim()) {
      showToast({ message: 'Tag name is required', type: 'error' });
      return;
    }

    try {
      setSaving(true);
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
        setTags(prev => [...prev, data.tag]);
        setNewTagName('');
        setNewTagColor(TAG_COLORS.blue);
        showToast({ message: 'Tag created', type: 'success' });
      } else {
        const error = await response.json();
        showToast({ message: error.error || 'Failed to create tag', type: 'error' });
      }
    } catch (error) {
      console.error('Error creating tag:', error);
      showToast({ message: 'Failed to create tag', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleStartEdit = (tag: UserTag) => {
    setEditingTag(tag);
    setEditName(tag.name);
    setEditColor(tag.color);
  };

  const handleCancelEdit = () => {
    setEditingTag(null);
    setEditName('');
    setEditColor('');
  };

  const handleSaveEdit = async () => {
    if (!editingTag) return;

    if (!editName.trim()) {
      showToast({ message: 'Tag name is required', type: 'error' });
      return;
    }

    try {
      setSaving(true);
      const response = await fetch(`/api/tags/${editingTag.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editName.trim(),
          color: editColor,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        setTags(prev =>
          prev.map(t => (t.id === data.tag.id ? data.tag : t))
        );
        handleCancelEdit();
        showToast({ message: 'Tag updated', type: 'success' });
      } else {
        const error = await response.json();
        showToast({ message: error.error || 'Failed to update tag', type: 'error' });
      }
    } catch (error) {
      console.error('Error updating tag:', error);
      showToast({ message: 'Failed to update tag', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (tag: UserTag) => {
    try {
      const response = await fetch(`/api/tags/${tag.id}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        setTags(prev => prev.filter(t => t.id !== tag.id));
        showToast({ message: 'Tag deleted', type: 'success' });
      } else {
        const error = await response.json();
        showToast({ message: error.error || 'Failed to delete tag', type: 'error' });
      }
    } catch (error) {
      console.error('Error deleting tag:', error);
      showToast({ message: 'Failed to delete tag', type: 'error' });
    } finally {
      setDeleteConfirm(null);
    }
  };

  // Group tags by type
  const defaultTags = tags.filter(t => t.tag_type === 'default');
  const customTags = tags.filter(t => t.tag_type === 'custom');
  const categoryTags = tags.filter(t => t.tag_type === 'category');

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="right" className="w-full sm:max-w-2xl overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Manage Your Tags</SheetTitle>
            <SheetDescription>
              Organize your papers with custom tags
            </SheetDescription>
          </SheetHeader>

          <div className="space-y-6 py-6">
            {loading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              </div>
            ) : (
              <>
                {/* Create New Tag */}
                <div className="space-y-3 p-4 border rounded-lg bg-accent/30">
                  <Label className="text-sm font-semibold">Create New Tag</Label>
                  <div className="space-y-3">
                    <div>
                      <Input
                        placeholder="Tag name"
                        value={newTagName}
                        onChange={(e) => setNewTagName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleCreateTag();
                        }}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-xs text-muted-foreground">Color</Label>
                      <div className="flex gap-2 flex-wrap">
                        {Object.entries(TAG_COLORS).map(([name, hex]) => (
                          <button
                            key={name}
                            type="button"
                            onClick={() => setNewTagColor(hex)}
                            className={`h-8 w-8 rounded-full border-2 transition-all ${
                              newTagColor === hex
                                ? 'border-primary scale-110 ring-2 ring-primary/20'
                                : 'border-transparent hover:scale-105'
                            }`}
                            style={{ backgroundColor: hex }}
                            title={name}
                          />
                        ))}
                      </div>
                    </div>
                    <Button
                      onClick={handleCreateTag}
                      disabled={saving || !newTagName.trim()}
                      className="w-full"
                      size="sm"
                    >
                      {saving ? (
                        <>
                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                          Creating...
                        </>
                      ) : (
                        <>
                          <Plus className="h-4 w-4 mr-2" />
                          Create Tag
                        </>
                      )}
                    </Button>
                  </div>
                </div>

                {/* Default Tags Section */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">★</span>
                    <h3 className="text-lg font-semibold">Default Tags</h3>
                    <span className="text-sm text-muted-foreground">
                      ({defaultTags.length})
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    System-wide tags you can customize for yourself
                  </p>
                  <div className="space-y-2">
                    {defaultTags.map(tag => (
                      <TagRow
                        key={tag.id}
                        tag={tag}
                        isEditing={editingTag?.id === tag.id}
                        editName={editName}
                        editColor={editColor}
                        onEditNameChange={setEditName}
                        onEditColorChange={setEditColor}
                        onStartEdit={handleStartEdit}
                        onCancelEdit={handleCancelEdit}
                        onSaveEdit={handleSaveEdit}
                        onDelete={() => {}} // Default tags can't be deleted
                        canDelete={false}
                        saving={saving}
                      />
                    ))}
                    {defaultTags.length === 0 && (
                      <p className="text-sm text-muted-foreground py-4 text-center">
                        No default tags available
                      </p>
                    )}
                  </div>
                </div>

                {/* Custom Tags Section */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-semibold">Custom Tags</h3>
                    <span className="text-sm text-muted-foreground">
                      ({customTags.length})
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Your personal tags
                  </p>
                  <div className="space-y-2">
                    {customTags.map(tag => (
                      <TagRow
                        key={tag.id}
                        tag={tag}
                        isEditing={editingTag?.id === tag.id}
                        editName={editName}
                        editColor={editColor}
                        onEditNameChange={setEditName}
                        onEditColorChange={setEditColor}
                        onStartEdit={handleStartEdit}
                        onCancelEdit={handleCancelEdit}
                        onSaveEdit={handleSaveEdit}
                        onDelete={() => setDeleteConfirm(tag)}
                        canDelete={true}
                        saving={saving}
                      />
                    ))}
                    {customTags.length === 0 && (
                      <p className="text-sm text-muted-foreground py-4 text-center">
                        No custom tags yet. Create one above!
                      </p>
                    )}
                  </div>
                </div>

                {/* Categories Section */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">📁</span>
                    <h3 className="text-lg font-semibold">Categories</h3>
                    <span className="text-sm text-muted-foreground">
                      ({categoryTags.length})
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    arXiv categories from your saved papers (auto-generated)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {categoryTags.map(tag => (
                      <TagChip key={tag.id} tag={tag} size="sm" />
                    ))}
                    {categoryTags.length === 0 && (
                      <p className="text-sm text-muted-foreground py-4 w-full text-center">
                        No category tags yet. They'll appear when you save papers.
                      </p>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </SheetContent>
      </Sheet>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={!!deleteConfirm} onOpenChange={() => setDeleteConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Tag?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{deleteConfirm?.name}"? This will remove it
              from all papers. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteConfirm && handleDelete(deleteConfirm)}
              className="bg-red-600 hover:bg-red-700"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

// Tag Row Component for editing
interface TagRowProps {
  tag: UserTag;
  isEditing: boolean;
  editName: string;
  editColor: string;
  onEditNameChange: (name: string) => void;
  onEditColorChange: (color: string) => void;
  onStartEdit: (tag: UserTag) => void;
  onCancelEdit: () => void;
  onSaveEdit: () => void;
  onDelete: () => void;
  canDelete: boolean;
  saving: boolean;
}

function TagRow({
  tag,
  isEditing,
  editName,
  editColor,
  onEditNameChange,
  onEditColorChange,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onDelete,
  canDelete,
  saving,
}: TagRowProps) {
  if (isEditing) {
    return (
      <div className="p-3 border rounded-lg bg-accent/50 space-y-3">
        <Input
          value={editName}
          onChange={(e) => onEditNameChange(e.target.value)}
          placeholder="Tag name"
          onKeyDown={(e) => {
            if (e.key === 'Enter') onSaveEdit();
            if (e.key === 'Escape') onCancelEdit();
          }}
        />
        <div className="flex gap-2 flex-wrap">
          {Object.entries(TAG_COLORS).map(([name, hex]) => (
            <button
              key={name}
              type="button"
              onClick={() => onEditColorChange(hex)}
              className={`h-6 w-6 rounded-full border-2 transition-all ${
                editColor === hex
                  ? 'border-primary scale-110'
                  : 'border-transparent hover:scale-105'
              }`}
              style={{ backgroundColor: hex }}
              title={name}
            />
          ))}
        </div>
        <div className="flex gap-2">
          <Button onClick={onSaveEdit} disabled={saving} size="sm" className="flex-1">
            {saving ? 'Saving...' : 'Save'}
          </Button>
          <Button variant="ghost" onClick={onCancelEdit} size="sm">
            Cancel
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between p-2 rounded-lg hover:bg-accent/30 transition-colors group">
      <TagChip tag={tag} size="md" />
      <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={() => onStartEdit(tag)}
          title="Edit tag"
        >
          <Pencil className="h-4 w-4" />
        </Button>
        {canDelete && (
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-red-600 hover:text-red-700 hover:bg-red-50"
            onClick={onDelete}
            title="Delete tag"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  );
}
