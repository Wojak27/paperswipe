'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Folder, Plus } from 'lucide-react';
import { Button } from './ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';
import { useToast } from './ui/toast';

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
  const [projects, setProjects] = useState(initialProjects);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [projectName, setProjectName] = useState('');
  const [creating, setCreating] = useState(false);
  const [loadingProjectId, setLoadingProjectId] = useState<string | null>(null);
  const { showToast } = useToast();

  // Redirect to last visited project if one exists
  useEffect(() => {
    try {
      const lastProjectId = localStorage.getItem('paperswipe-last-visited-project');
      if (lastProjectId && initialProjects.some(p => p.id === lastProjectId)) {
        router.replace(`/me/projects/${lastProjectId}`);
      }
    } catch {}
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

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
        setProjects(prev => [...prev, { ...project, paperCount: 0 }]);
        setProjectName('');
        setShowCreateDialog(false);
        showToast({ message: 'Project created!', type: 'success' });
      } else {
        const data = await response.json();
        showToast({ message: data.error || 'Failed to create project', type: 'error' });
      }
    } catch (error) {
      console.error('Error creating project:', error);
      showToast({ message: 'Failed to create project', type: 'error' });
    } finally {
      setCreating(false);
    }
  };

  return (
    <>
      <div className="mb-8 flex items-start justify-between">
        <div>
          <h1 className="text-3xl font-bold mb-2">My Projects</h1>
          <p className="text-muted-foreground">
            Organize your saved papers into projects.
            {tier === 'free' && ' Free tier: 2 custom projects + default Bookmarks.'}
            {(tier === 'pro' || tier === 'lifetime') && ' Unlimited projects!'}
          </p>
        </div>
        {canCreateMore && (
          <Button onClick={() => setShowCreateDialog(true)}>
            <Plus className="h-4 w-4 mr-2" />
            New Project
          </Button>
        )}
      </div>

      {/* Project limit info */}
      {tier === 'free' && (
        <div className="mb-6 p-4 bg-secondary rounded-lg border border-border">
          <p className="text-sm">
            <strong>Projects: {customProjectsCount}/2 custom projects used</strong>
            <br />
            <Link href="/pro" className="text-primary hover:underline">
              Upgrade to Pro
            </Link> for unlimited projects.
          </p>
        </div>
      )}

      {/* Projects list */}
      <div className="space-y-4">
        {projects.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">
            <p>No projects yet. Create your first project!</p>
          </div>
        ) : (
          projects.map((project) => (
            <Link
              key={project.id}
              href={`/me/projects/${project.id}`}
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
              </div>
            </Link>
          ))
        )}
      </div>

      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create New Project</DialogTitle>
            <DialogDescription>
              Give your project a name to organize your saved papers.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateProject} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-2">
                Project Name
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
                {creating ? 'Creating...' : 'Create Project'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
