'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { createClient } from '@/lib/supabase/client';

export interface Tag {
  id: string;
  name: string;
  color: string;
  priority: number;
  is_default: boolean;
  created_at: string;
}

export function useTags(workIds?: string[]) {
  const [tags, setTags] = useState<Tag[]>([]);
  const [workTagMap, setWorkTagMap] = useState<Record<string, Tag[]>>({});
  const [loading, setLoading] = useState(true);

  const fetchTags = useCallback(async () => {
    try {
      const res = await fetch('/api/tags');
      if (res.ok) {
        const data = await res.json();
        setTags(data.tags || []);
      }
    } catch (error) {
      console.error('Error fetching tags:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchWorkTags = useCallback(async (ids: string[]) => {
    if (ids.length === 0) {
      setWorkTagMap({});
      return;
    }

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from('work_tags')
        .select('work_id, tag_id, user_work_tags(id, name, color, priority, is_default)')
        .in('work_id', ids);

      if (error) throw error;

      const map: Record<string, Tag[]> = {};
      for (const row of data || []) {
        const tag = row.user_work_tags as unknown as Tag | null;
        if (!tag) continue;
        if (!map[row.work_id]) map[row.work_id] = [];
        map[row.work_id].push(tag);
      }
      // Sort tags by priority within each work
      for (const key of Object.keys(map)) {
        map[key].sort((a, b) => a.priority - b.priority);
      }
      setWorkTagMap(map);
    } catch (error) {
      console.error('Error fetching work tags:', error);
    }
  }, []);

  useEffect(() => {
    fetchTags();
  }, [fetchTags]);

  // Stable serialized key for workIds
  const workIdsKey = useMemo(() => (workIds || []).sort().join(','), [workIds]);

  useEffect(() => {
    if (workIds && workIds.length > 0) {
      fetchWorkTags(workIds);
    }
  }, [workIdsKey, fetchWorkTags]); // eslint-disable-line react-hooks/exhaustive-deps

  const createTag = useCallback(async (name: string, color: string) => {
    const res = await fetch('/api/tags', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, color }),
    });
    if (!res.ok) {
      const data = await res.json();
      throw new Error(data.error || 'Failed to create tag');
    }
    const { tag } = await res.json();
    setTags(prev => [...prev, tag]);
    return tag as Tag;
  }, []);

  const deleteTag = useCallback(async (id: string) => {
    const res = await fetch(`/api/tags/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      const data = await res.json();
      throw new Error(data.error || 'Failed to delete tag');
    }
    setTags(prev => prev.filter(t => t.id !== id));
    // Remove from workTagMap
    setWorkTagMap(prev => {
      const updated = { ...prev };
      for (const key of Object.keys(updated)) {
        updated[key] = updated[key].filter(t => t.id !== id);
      }
      return updated;
    });
  }, []);

  const updateTag = useCallback(async (id: string, updates: { name?: string; color?: string }) => {
    const res = await fetch(`/api/tags/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    if (!res.ok) {
      const data = await res.json();
      throw new Error(data.error || 'Failed to update tag');
    }
    const { tag } = await res.json();
    setTags(prev => prev.map(t => t.id === id ? tag : t));
    // Update in workTagMap
    setWorkTagMap(prev => {
      const updated = { ...prev };
      for (const key of Object.keys(updated)) {
        updated[key] = updated[key].map(t => t.id === id ? { ...t, ...updates } : t);
      }
      return updated;
    });
  }, []);

  const reorderTags = useCallback(async (reordered: Tag[]) => {
    setTags(reordered);
    try {
      await fetch('/api/tags/reorder', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tags: reordered.map((t, i) => ({ id: t.id, priority: i })),
        }),
      });
    } catch (error) {
      console.error('Error reordering tags:', error);
    }
  }, []);

  const assignTag = useCallback(async (tagId: string, workId: string) => {
    const res = await fetch('/api/tags/papers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tagId, workId }),
    });
    if (!res.ok) throw new Error('Failed to assign tag');

    // Optimistic update
    const tag = tags.find(t => t.id === tagId);
    if (tag) {
      setWorkTagMap(prev => {
        const existing = prev[workId] || [];
        if (existing.some(t => t.id === tagId)) return prev;
        return {
          ...prev,
          [workId]: [...existing, tag].sort((a, b) => a.priority - b.priority),
        };
      });
    }
  }, [tags]);

  const removeTag = useCallback(async (tagId: string, workId: string) => {
    const res = await fetch('/api/tags/papers', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tagId, workId }),
    });
    if (!res.ok) throw new Error('Failed to remove tag');

    // Optimistic update
    setWorkTagMap(prev => ({
      ...prev,
      [workId]: (prev[workId] || []).filter(t => t.id !== tagId),
    }));
  }, []);

  return {
    tags,
    loading,
    workTagMap,
    createTag,
    updateTag,
    deleteTag,
    reorderTags,
    assignTag,
    removeTag,
    refetch: fetchTags,
    refetchWorkTags: () => workIds ? fetchWorkTags(workIds) : Promise.resolve(),
  };
}
