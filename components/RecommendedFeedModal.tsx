"use client";

import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Loader2, FolderOpen, Sparkles } from "lucide-react";
import { useToast } from "@/components/ui/toast";

interface Project {
  id: string;
  name: string;
  paper_count?: number;
}

interface RecommendedFeedModalProps {
  open: boolean;
  onClose: () => void;
  onProjectSelect: (projectId: string) => void;
}

export default function RecommendedFeedModal({
  open,
  onClose,
  onProjectSelect,
}: RecommendedFeedModalProps) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    if (open) {
      fetchProjects();
    }
  }, [open]);

  const fetchProjects = async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/projects");
      if (!response.ok) {
        throw new Error("Failed to fetch projects");
      }
      const data = await response.json();
      setProjects(data.projects || []);

      // Auto-select first project if available
      if (data.projects && data.projects.length > 0) {
        setSelectedProjectId(data.projects[0].id);
      }
    } catch (error) {
      console.error("Error fetching projects:", error);
      showToast({
        message: "Failed to load projects",
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = () => {
    if (selectedProjectId) {
      onProjectSelect(selectedProjectId);
      onClose();
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            Select Project for Recommendations
          </DialogTitle>
          <DialogDescription>
            Choose a project to get personalized paper recommendations based on
            your saved papers.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : projects.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <FolderOpen className="h-12 w-12 mx-auto mb-3 opacity-50" />
              <p className="text-sm">No projects found</p>
              <p className="text-xs mt-1">Create a project to get started</p>
            </div>
          ) : (
            <div className="space-y-2">
              {projects.map((project) => (
                <button
                  key={project.id}
                  onClick={() => setSelectedProjectId(project.id)}
                  className={`w-full p-4 rounded-lg border-2 transition-all text-left ${
                    selectedProjectId === project.id
                      ? "border-primary bg-primary/5"
                      : "border-border hover:border-primary/50"
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="font-medium text-sm">{project.name}</div>
                      {project.paper_count !== undefined && (
                        <div className="text-xs text-muted-foreground mt-1">
                          {project.paper_count} paper{project.paper_count !== 1 ? "s" : ""}
                        </div>
                      )}
                    </div>
                    {selectedProjectId === project.id && (
                      <div className="w-5 h-5 rounded-full bg-primary flex items-center justify-center flex-shrink-0">
                        <div className="w-2 h-2 rounded-full bg-white" />
                      </div>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex gap-3 justify-end">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={handleConfirm}
            disabled={!selectedProjectId || loading}
          >
            Continue
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
