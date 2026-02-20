'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Check, AlertCircle } from 'lucide-react';

export default function PromoCodeInput() {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleRedeem = async () => {
    if (!code.trim()) return;

    setLoading(true);
    setMessage(null);

    try {
      const response = await fetch('/api/promo/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: code.trim() }),
      });

      const data = await response.json();

      if (response.ok) {
        setMessage({ type: 'success', text: data.message || 'Promo code redeemed successfully!' });
        setCode('');

        // Reload page after success to update UI with new tier
        setTimeout(() => {
          window.location.reload();
        }, 2000);
      } else {
        setMessage({ type: 'error', text: data.error || 'Failed to redeem code' });
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Failed to redeem code' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <input
          type="text"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="Enter promo code"
          className="flex-1 px-3 py-2 bg-background border border-border rounded-md text-sm uppercase"
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              handleRedeem();
            }
          }}
        />
        <Button
          onClick={handleRedeem}
          disabled={loading || !code.trim()}
        >
          {loading ? 'Redeeming...' : 'Redeem'}
        </Button>
      </div>

      {message && (
        <div
          className={`flex items-center gap-2 p-3 rounded-md text-sm ${
            message.type === 'success'
              ? 'bg-green-500/10 text-green-500 border border-green-500/20'
              : 'bg-destructive/10 text-destructive border border-destructive/20'
          }`}
        >
          {message.type === 'success' ? (
            <Check className="w-4 h-4 flex-shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
          )}
          <p>{message.text}</p>
        </div>
      )}
    </div>
  );
}
