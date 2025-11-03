'use client';

import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { createClient } from '@/lib/supabase/client';
import { useToast } from '@/components/ui/toast';

interface AuthGateModalProps {
  open: boolean;
  onClose: () => void;
}

export default function AuthGateModal({ open, onClose }: AuthGateModalProps) {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const { showToast } = useToast();

  const handleSendMagicLink = async () => {
    if (!email) return;

    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: `${window.location.origin}/deck${window.location.search}`,
        },
      });

      if (error) {
        showToast({ message: error.message, type: 'error' });
      } else {
        setSent(true);
        showToast({ message: 'Check your email for the magic link', type: 'success' });
      }
    } catch (error) {
      console.error('Error sending magic link:', error);
      showToast({ message: 'Failed to send magic link', type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Sign in to save your swipes</DialogTitle>
          <DialogDescription>
            {sent
              ? 'Magic link sent! Check your email and click the link to sign in.'
              : 'Enter your email to receive a magic link. No password needed.'}
          </DialogDescription>
        </DialogHeader>

        {!sent && (
          <div className="space-y-4">
            <Input
              type="email"
              placeholder="your@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  handleSendMagicLink();
                }
              }}
            />
            <Button
              onClick={handleSendMagicLink}
              disabled={loading || !email}
              className="w-full"
            >
              {loading ? 'Sending...' : 'Send magic link'}
            </Button>
          </div>
        )}

        {sent && (
          <Button onClick={onClose} variant="outline" className="w-full">
            Close
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}
