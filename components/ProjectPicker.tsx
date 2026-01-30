'use client';

import { useState, useEffect, useRef } from 'react';
import { Check, Plus } from 'lucide-react';
import { Button } from './ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from './ui/dialog';

interface Project {
  id: string;
  name: string;
  is_default: boolean;
}

interface ProjectPickerProps {
  onSelectProject: (projectId: string) => void;
  selectedProjectId?: string;
}

export default function ProjectPicker({ onSelectProject, selectedProjectId }: ProjectPickerProps) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasFetchedRef = useRef(false);

  useEffect(() => {
    // Only fetch once per component lifecycle
    if (!hasFetchedRef.current) {
      hasFetchedRef.current = true;
      fetchProjects();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchProjects = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/projects');
      if (response.ok) {
        const data = await response.json();
        const fetchedProjects: Project[] = data.projects || [];

        // Sort: last-used first, then default, then alphabetical
        let lastUsedId: string | null = null;
        try {
          lastUsedId = localStorage.getItem('paperswipe-last-project');
        } catch {}

        const sorted = [...fetchedProjects].sort((a, b) => {
          if (lastUsedId) {
            if (a.id === lastUsedId) return -1;
            if (b.id === lastUsedId) return 1;
          }
          if (a.is_default && !b.is_default) return -1;
          if (!a.is_default && b.is_default) return 1;
          return a.name.localeCompare(b.name);
        });

        setProjects(sorted);

        // Auto-select: last-used project first, then default
        if (!selectedProjectId && sorted.length > 0) {
          const lastUsed = lastUsedId ? sorted.find((p) => p.id === lastUsedId) : null;
          const defaultProject = sorted.find((p: Project) => p.is_default);
          const toSelect = lastUsed || defaultProject;
          if (toSelect) {
            onSelectProject(toSelect.id);
          }
        }
      }
    } catch (error) {
      console.error('Error fetching projects:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateProject = async () => {
    if (!newProjectName.trim()) return;

    setCreating(true);
    setError(null);
    try {
      const response = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newProjectName.trim() }),
      });

      if (response.ok) {
        const data = await response.json();
        setProjects(prev => [...prev, data.project]);
        setNewProjectName('');
        setShowCreateDialog(false);
        onSelectProject(data.project.id);
      } else {
        const data = await response.json();
        setError(data.error || 'Failed to create project');
      }
    } catch (error) {
      console.error('Error creating project:', error);
      setError('Failed to create project');
    } finally {
      setCreating(false);
    }
  };

  const selectedProject = projects.find(p => p.id === selectedProjectId);

  return (
    <div className="space-y-2">
      <label className="text-sm font-medium">Save to project</label>
      <div className="flex gap-2">
        <select
          value={selectedProjectId || ''}
          onChange={(e) => onSelectProject(e.target.value)}
          className="flex-1 px-3 py-2 bg-background border border-border rounded-md text-sm"
          disabled={loading}
        >
          {loading ? (
            <option>Loading...</option>
          ) : (
            <>
              {!selectedProjectId && <option value="">Select a project...</option>}
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name} {project.is_default ? '(Default)' : ''}
                </option>
              ))}
            </>
          )}
        </select>

        <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
          <DialogTrigger asChild>
            <Button variant="outline" size="sm">
              <Plus className="w-4 h-4" />
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create New Project</DialogTitle>
              <DialogDescription>
                Organize your saved papers into projects. Free tier: 2 custom projects. Pro: unlimited.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 mt-4">
              <div>
                <input
                  type="text"
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  placeholder="Project name"
                  className="w-full px-3 py-2 bg-background border border-border rounded-md text-sm"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      handleCreateProject();
                    }
                  }}
                  autoFocus
                />
              </div>
              {error && (
                <div className="text-sm text-destructive">{error}</div>
              )}
              <div className="flex gap-2 justify-end">
                <Button
                  variant="outline"
                  onClick={() => {
                    setShowCreateDialog(false);
                    setError(null);
                    setNewProjectName('');
                  }}
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleCreateProject}
                  disabled={creating || !newProjectName.trim()}
                >
                  {creating ? 'Creating...' : 'Create'}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
      {selectedProject && (
        <p className="text-xs text-muted-foreground">
          Paper will be saved to "{selectedProject.name}"
        </p>
      )}
    </div>
  );
}
