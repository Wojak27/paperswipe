'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Plus, Trash2, Edit, Save, X } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { TAG_COLORS } from '@/lib/types/tags';
import { useToast } from '@/components/ui/toast';

interface DefaultTag {
  id: string;
  name: string;
  color: string;
  description: string | null;
  sort_order: number;
  is_active: boolean;
  tag_type: 'label' | 'category';
  created_at: string;
  updated_at: string;
}

export default function DefaultTagsPage() {
  const [tags, setTags] = useState<DefaultTag[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [editingTag, setEditingTag] = useState<DefaultTag | null>(null);
  const [newTag, setNewTag] = useState<{
    name: string;
    color: string;
    description: string;
  }>({
    name: '',
    color: TAG_COLORS.blue,
    description: '',
  });
  const { showToast } = useToast();

  useEffect(() => {
    fetchTags();
  }, []);

  const fetchTags = async () => {
    try {
      const response = await fetch('/api/admin/default-tags');
      if (response.ok) {
        const data = await response.json();
        setTags(data.tags);
      }
    } catch (error) {
      console.error('Error fetching tags:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async () => {
    if (!newTag.name.trim()) {
      showToast({ message: 'Tag name is required', type: 'error' });
      return;
    }

    try {
      const response = await fetch('/api/admin/default-tags', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newTag.name.trim(),
          color: newTag.color,
          description: newTag.description.trim() || null,
          tag_type: 'label',
        }),
      });

      if (response.ok) {
        const data = await response.json();
        setTags([...tags, data.tag]);
        setShowCreateDialog(false);
        setNewTag({ name: '', color: TAG_COLORS.blue, description: '' });
        showToast({ message: 'Tag created successfully', type: 'success' });
      } else {
        const error = await response.json();
        showToast({ message: error.error || 'Failed to create tag', type: 'error' });
      }
    } catch (error) {
      console.error('Error creating tag:', error);
      showToast({ message: 'Failed to create tag', type: 'error' });
    }
  };

  const handleUpdate = async (tag: DefaultTag) => {
    try {
      const response = await fetch(`/api/admin/default-tags/${tag.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: tag.name,
          color: tag.color,
          description: tag.description,
          is_active: tag.is_active,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        setTags(tags.map(t => t.id === tag.id ? data.tag : t));
        setEditingTag(null);
        showToast({ message: 'Tag updated successfully', type: 'success' });
      } else {
        const error = await response.json();
        showToast({ message: error.error || 'Failed to update tag', type: 'error' });
      }
    } catch (error) {
      console.error('Error updating tag:', error);
      showToast({ message: 'Failed to update tag', type: 'error' });
    }
  };

  const handleDeactivate = async (tagId: string) => {
    if (!confirm('Deactivate this default tag? It will be hidden from users.')) return;

    try {
      const response = await fetch(`/api/admin/default-tags/${tagId}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        setTags(tags.map(t => t.id === tagId ? { ...t, is_active: false } : t));
        showToast({ message: 'Tag deactivated', type: 'success' });
      } else {
        showToast({ message: 'Failed to deactivate tag', type: 'error' });
      }
    } catch (error) {
      console.error('Error deactivating tag:', error);
      showToast({ message: 'Failed to deactivate tag', type: 'error' });
    }
  };

  if (loading) {
    return <div className="text-center py-12">Loading...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold">Default Tags</h2>
          <p className="text-muted-foreground mt-2">
            Manage default tags that are available to all users
          </p>
        </div>
        <Button onClick={() => setShowCreateDialog(true)}>
          <Plus className="h-4 w-4 mr-2" />
          Create Tag
        </Button>
      </div>

      <div className="bg-card rounded-lg border">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="border-b">
              <tr className="text-left">
                <th className="px-6 py-4 font-semibold">Tag</th>
                <th className="px-6 py-4 font-semibold">Color</th>
                <th className="px-6 py-4 font-semibold">Description</th>
                <th className="px-6 py-4 font-semibold">Status</th>
                <th className="px-6 py-4 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {tags.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-muted-foreground">
                    No default tags found. Create one to get started.
                  </td>
                </tr>
              ) : (
                tags.map((tag) => (
                  <tr key={tag.id} className={!tag.is_active ? 'opacity-50' : ''}>
                    <td className="px-6 py-4">
                      {editingTag?.id === tag.id ? (
                        <Input
                          value={editingTag.name}
                          onChange={(e) =>
                            setEditingTag({ ...editingTag, name: e.target.value })
                          }
                          className="max-w-xs"
                        />
                      ) : (
                        <div className="flex items-center gap-2">
                          <span
                            className="h-3 w-3 rounded-full"
                            style={{ backgroundColor: tag.color }}
                          />
                          <span className="font-medium">{tag.name}</span>
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      {editingTag?.id === tag.id ? (
                        <div className="flex gap-2 flex-wrap max-w-xs">
                          {Object.entries(TAG_COLORS).map(([name, hex]) => (
                            <button
                              key={name}
                              type="button"
                              onClick={() =>
                                setEditingTag({ ...editingTag, color: hex })
                              }
                              className={`h-6 w-6 rounded-full border-2 transition-all ${
                                editingTag.color === hex
                                  ? 'border-primary scale-110'
                                  : 'border-transparent hover:scale-105'
                              }`}
                              style={{ backgroundColor: hex }}
                              title={name}
                            />
                          ))}
                        </div>
                      ) : (
                        <span
                          className="inline-block px-3 py-1 rounded-full text-xs font-medium"
                          style={{
                            backgroundColor: `${tag.color}20`,
                            color: tag.color,
                          }}
                        >
                          {tag.color}
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      {editingTag?.id === tag.id ? (
                        <Input
                          value={editingTag.description || ''}
                          onChange={(e) =>
                            setEditingTag({ ...editingTag, description: e.target.value })
                          }
                          placeholder="Optional description"
                          className="max-w-sm"
                        />
                      ) : (
                        <span className="text-sm text-muted-foreground">
                          {tag.description || '-'}
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                          tag.is_active
                            ? 'bg-green-100 text-green-800'
                            : 'bg-gray-100 text-gray-800'
                        }`}
                      >
                        {tag.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        {editingTag?.id === tag.id ? (
                          <>
                            <Button
                              size="sm"
                              onClick={() => handleUpdate(editingTag)}
                              variant="default"
                            >
                              <Save className="h-3 w-3 mr-1" />
                              Save
                            </Button>
                            <Button
                              size="sm"
                              onClick={() => setEditingTag(null)}
                              variant="ghost"
                            >
                              <X className="h-3 w-3 mr-1" />
                              Cancel
                            </Button>
                          </>
                        ) : (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setEditingTag(tag)}
                            >
                              <Edit className="h-3 w-3 mr-1" />
                              Edit
                            </Button>
                            {tag.is_active && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleDeactivate(tag.id)}
                                className="text-red-600 hover:text-red-700 hover:bg-red-50"
                              >
                                <Trash2 className="h-3 w-3 mr-1" />
                                Deactivate
                              </Button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Dialog */}
      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Default Tag</DialogTitle>
            <DialogDescription>
              Create a new default tag that will be available to all users.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="name">Tag Name *</Label>
              <Input
                id="name"
                value={newTag.name}
                onChange={(e) => setNewTag({ ...newTag, name: e.target.value })}
                placeholder="e.g., Interesting"
              />
            </div>
            <div className="space-y-2">
              <Label>Color</Label>
              <div className="flex gap-2 flex-wrap">
                {Object.entries(TAG_COLORS).map(([name, hex]) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setNewTag({ ...newTag, color: hex })}
                    className={`h-8 w-8 rounded-full border-2 transition-all ${
                      newTag.color === hex
                        ? 'border-primary scale-110'
                        : 'border-transparent hover:scale-105'
                    }`}
                    style={{ backgroundColor: hex }}
                    title={name}
                  />
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Description (Optional)</Label>
              <Input
                id="description"
                value={newTag.description}
                onChange={(e) => setNewTag({ ...newTag, description: e.target.value })}
                placeholder="Brief description of the tag"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setShowCreateDialog(false)}>
              Cancel
            </Button>
            <Button onClick={handleCreate}>Create Tag</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
