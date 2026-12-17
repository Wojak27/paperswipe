"use client";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { FolderPlus, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";

interface ProjectRequiredModalProps {
  open: boolean;
  onClose: () => void;
}

export default function ProjectRequiredModal({
  open,
  onClose,
}: ProjectRequiredModalProps) {
  const router = useRouter();

  const handleCreateProject = () => {
    onClose();
    router.push("/projects");
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            Collection Required
          </DialogTitle>
          <DialogDescription>
            To use the Recommended feed, you need to create a collection and save
            some papers first.
          </DialogDescription>
        </DialogHeader>

        <div className="py-6">
          <div className="bg-muted/50 rounded-lg p-6 text-center space-y-4">
            <FolderPlus className="h-16 w-16 mx-auto text-muted-foreground/50" />
            <div className="space-y-2">
              <h3 className="font-semibold text-sm">How it works</h3>
              <ol className="text-sm text-muted-foreground space-y-2 text-left max-w-xs mx-auto">
                <li className="flex gap-2">
                  <span className="font-semibold flex-shrink-0">1.</span>
                  <span>Create a collection to organize your papers</span>
                </li>
                <li className="flex gap-2">
                  <span className="font-semibold flex-shrink-0">2.</span>
                  <span>Save papers that interest you to your collection</span>
                </li>
                <li className="flex gap-2">
                  <span className="font-semibold flex-shrink-0">3.</span>
                  <span>Get AI-powered recommendations based on your papers</span>
                </li>
              </ol>
            </div>
          </div>
        </div>

        <div className="flex gap-3 justify-end">
          <Button variant="outline" onClick={onClose}>
            Maybe Later
          </Button>
          <Button onClick={handleCreateProject} className="gap-2">
            <FolderPlus className="h-4 w-4" />
            Create Collection
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
