'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Folder, MoreVertical, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import ConfirmDeleteDialog from '@/components/shared-ui/ConfirmDeleteDialog';
import { useToast } from '@/components/ui/toast';
import { useConsoleCache } from '@/lib/consoleCacheStore';

interface Project {
  id: string;
  name: string;
  is_default: boolean;
  created_at: string;
  paperCount: number;
}

interface ProjectsListProps {
  initialProjects: Project[];
  tier: 'free' | 'pro' | 'lifetime';
}

export default function ProjectsList({ initialProjects, tier }: ProjectsListProps) {
  const router = useRouter();
  const cached = useConsoleCache((s) => s.projectsList);
  const setProjectsListCache = useConsoleCache((s) => s.setProjectsList);
  const [projects, setProjects] = useState(cached?.projects ?? initialProjects);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [projectName, setProjectName] = useState('');
  const [creating, setCreating] = useState(false);
  const [loadingProjectId, setLoadingProjectId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const { showToast } = useToast();

  // Redirect to last visited project — check synchronously to avoid flash
  const [redirecting] = useState(() => {
    try {
      const lastProjectId = localStorage.getItem('paperswipe-last-visited-project');
      return !!(lastProjectId && initialProjects.some(p => p.id === lastProjectId));
    } catch { return false; }
  });

  useEffect(() => {
    try {
      const lastProjectId = localStorage.getItem('paperswipe-last-visited-project');
      if (lastProjectId && initialProjects.some(p => p.id === lastProjectId)) {
        router.replace(`/console/projects/${lastProjectId}`);
      }
    } catch {}
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Sync state when server re-renders with fresh data and update cache
  useEffect(() => {
    setProjects(initialProjects);
    setProjectsListCache(initialProjects, tier);
  }, [initialProjects, tier, setProjectsListCache]);

  const customProjectsCount = projects.filter(p => !p.is_default).length;
  const canCreateMore = tier === 'pro' || tier === 'lifetime' || customProjectsCount < 2;

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectName.trim()) return;

    setCreating(true);
    try {
      const response = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: projectName.trim() }),
      });

      if (response.ok) {
        const { project } = await response.json();
        setProjects(prev => {
          const updated = [...prev, { ...project, paperCount: 0 }];
          setProjectsListCache(updated, tier);
          return updated;
        });
        setProjectName('');
        setShowCreateDialog(false);
        showToast({ message: 'Collection created!', type: 'success' });
      } else {
        const data = await response.json();
        showToast({ message: data.error || 'Failed to create collection', type: 'error' });
      }
    } catch (error) {
      console.error('Error creating project:', error);
      showToast({ message: 'Failed to create collection', type: 'error' });
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteProject = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const response = await fetch(`/api/projects/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      if (response.ok) {
        setProjects(prev => {
          const updated = prev.filter(p => p.id !== deleteTarget.id);
          setProjectsListCache(updated, tier);
          return updated;
        });
        showToast({ message: 'Collection deleted', type: 'success' });
        try {
          const lastProjectId = localStorage.getItem('paperswipe-last-visited-project');
          if (lastProjectId === deleteTarget.id) {
            localStorage.removeItem('paperswipe-last-visited-project');
          }
        } catch {}
      } else {
        const data = await response.json();
        showToast({ message: data.error || 'Failed to delete collection', type: 'error' });
      }
    } catch (error) {
      console.error('Error deleting project:', error);
      showToast({ message: 'Failed to delete collection', type: 'error' });
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  // Don't render the list while redirecting to last visited project
  if (redirecting) return null;

  return (
    <>
      <div className="mb-8 flex items-start justify-between">
        <div>
          <h1 className="text-3xl font-bold mb-2">My Collections</h1>
          <p className="text-muted-foreground">
            Organize your saved papers into collections.
            {tier === 'free' && ' Free tier: 2 custom collections + default Bookmarks.'}
            {(tier === 'pro' || tier === 'lifetime') && ' Unlimited collections!'}
          </p>
        </div>
        {canCreateMore && (
          <Button onClick={() => setShowCreateDialog(true)}>
            <Plus className="h-4 w-4 mr-2" />
            New Collection
          </Button>
        )}
      </div>

      {/* Project limit info */}
      {tier === 'free' && (
        <div className="mb-6 p-4 bg-secondary rounded-lg border border-border">
          <p className="text-sm">
            <strong>Collections: {customProjectsCount}/2 custom collections used</strong>
            <br />
            <Link href="/pro" className="text-primary hover:underline">
              Upgrade to Pro
            </Link> for unlimited collections.
          </p>
        </div>
      )}

      {/* Projects list */}
      <div className="space-y-4">
        {projects.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">
            <p>No collections yet. Create your first collection!</p>
          </div>
        ) : (
          projects.map((project) => (
            <Link
              key={project.id}
              href={`/console/projects/${project.id}`}
              onClick={() => setLoadingProjectId(project.id)}
              className="block p-6 bg-card border border-border rounded-lg hover:border-primary transition-colors relative overflow-hidden"
            >
              {loadingProjectId === project.id && (
                <div className="absolute inset-0 z-10 bg-card/60 backdrop-blur-[1px]">
                  <div
                    className="absolute inset-0"
                    style={{
                      background: 'linear-gradient(90deg, transparent 25%, hsl(var(--muted-foreground) / 0.08) 50%, transparent 75%)',
                      backgroundSize: '200% 100%',
                      animation: 'shimmer 1.5s ease-in-out infinite',
                    }}
                  />
                </div>
              )}
              <div className="flex items-start gap-4">
                <Folder className="w-6 h-6 text-primary flex-shrink-0 mt-1" />
                <div className="flex-1 min-w-0">
                  <h3 className="text-lg font-semibold mb-1">
                    {project.name}
                    {project.is_default && (
                      <span className="ml-2 text-xs text-muted-foreground font-normal">
                        (Default)
                      </span>
                    )}
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    {project.paperCount} {project.paperCount === 1 ? 'paper' : 'papers'}
                  </p>
                </div>
                {!project.is_default && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        className="p-1 rounded-md hover:bg-muted flex-shrink-0"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                        }}
                      >
                        <MoreVertical className="w-5 h-5 text-muted-foreground" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                    }}>
                      <DropdownMenuItem
                        className="text-destructive focus:text-destructive"
                        onClick={() => setDeleteTarget({ id: project.id, name: project.name })}
                      >
                        <Trash2 className="w-4 h-4 mr-2" />
                        Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            </Link>
          ))
        )}
      </div>

      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create New Collection</DialogTitle>
            <DialogDescription>
              Give your collection a name to organize your saved papers.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateProject} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-2">
                Collection Name
              </label>
              <input
                type="text"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                className="w-full px-3 py-2 border border-border rounded-md"
                placeholder="e.g., Machine Learning Papers"
                maxLength={50}
                required
              />
            </div>

            <div className="flex gap-2 justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setShowCreateDialog(false);
                  setProjectName('');
                }}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={creating || !projectName.trim()}>
                {creating ? 'Creating...' : 'Create Collection'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDeleteDialog
        open={!!deleteTarget}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}
        onConfirm={handleDeleteProject}
        title={`Delete "${deleteTarget?.name}"?`}
        description="This will permanently delete this collection and all its saved papers, annotations, and files. This action cannot be undone."
      />
    </>
  );
}
