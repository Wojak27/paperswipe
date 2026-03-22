'use client';

import { useRouter } from 'next/navigation';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogAction,
  AlertDialogCancel,
} from '@/components/ui/alert-dialog';
import { Layers, Crown } from 'lucide-react';

interface DeckLimitModalProps {
  open: boolean;
  onClose: () => void;
}

export default function DeckLimitModal({ open, onClose }: DeckLimitModalProps) {
  const router = useRouter();

  const handleManageDecks = () => {
    onClose();
    router.push('/console/deck?tab=new-deck');
  };

  const handleUpgrade = () => {
    onClose();
    router.push('/pricing');
  };

  return (
    <AlertDialog open={open} onOpenChange={onClose}>
      <AlertDialogContent className="max-w-md">
        <AlertDialogHeader>
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 rounded-full bg-amber-100 dark:bg-amber-900/50">
              <Layers className="h-5 w-5 text-amber-600 dark:text-amber-400" />
            </div>
            <AlertDialogTitle>Deck Limit Reached</AlertDialogTitle>
          </div>
          <AlertDialogDescription className="text-left">
            Free users can have a maximum of 2 decks. To create a new deck, you can either remove an existing deck or upgrade to Pro for unlimited decks.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="flex-col sm:flex-row gap-2">
          <AlertDialogCancel onClick={handleManageDecks} className="sm:flex-1">
            Manage Decks
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={handleUpgrade}
            className="sm:flex-1 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white gap-2"
          >
            <Crown className="h-4 w-4" />
            Upgrade to Pro
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
