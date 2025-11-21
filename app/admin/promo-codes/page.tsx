'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Plus, Trash2, Edit } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface PromoCode {
  code: string;
  type: 'discount' | 'free_forever';
  discount_percent: number | null;
  max_uses: number | null;
  current_uses: number;
  expires_at: string | null;
  created_at: string;
  is_active: boolean;
  redemption_count: number;
}

export default function PromoCodesPage() {
  const [promoCodes, setPromoCodes] = useState<PromoCode[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateDialog, setShowCreateDialog] = useState(false);

  useEffect(() => {
    fetchPromoCodes();
  }, []);

  const fetchPromoCodes = async () => {
    try {
      const response = await fetch('/api/admin/promo-codes');
      if (response.ok) {
        const data = await response.json();
        setPromoCodes(data.promoCodes);
      }
    } catch (error) {
      console.error('Error fetching promo codes:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (code: string) => {
    if (!confirm(`Delete promo code "${code}"?`)) return;

    try {
      const response = await fetch(`/api/admin/promo-codes/${code}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        setPromoCodes(prev => prev.filter(pc => pc.code !== code));
      } else {
        alert('Failed to delete promo code');
      }
    } catch (error) {
      console.error('Error deleting promo code:', error);
      alert('Failed to delete promo code');
    }
  };

  if (loading) {
    return <div className="text-center py-12">Loading...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold">Promo Codes</h2>
          <p className="text-muted-foreground mt-2">Manage promotional codes and discounts</p>
        </div>
        <Button onClick={() => setShowCreateDialog(true)}>
          <Plus className="h-4 w-4 mr-2" />
          Create Code
        </Button>
      </div>

      {promoCodes.length === 0 ? (
        <div className="text-center py-12 border border-dashed border-border rounded-lg">
          <p className="text-muted-foreground">No promo codes yet</p>
        </div>
      ) : (
        <div className="border border-border rounded-lg overflow-hidden">
          <table className="w-full">
            <thead className="bg-muted">
              <tr>
                <th className="text-left px-4 py-3 text-sm font-medium">Code</th>
                <th className="text-left px-4 py-3 text-sm font-medium">Type</th>
                <th className="text-left px-4 py-3 text-sm font-medium">Discount</th>
                <th className="text-left px-4 py-3 text-sm font-medium">Uses</th>
                <th className="text-left px-4 py-3 text-sm font-medium">Expires</th>
                <th className="text-left px-4 py-3 text-sm font-medium">Status</th>
                <th className="text-right px-4 py-3 text-sm font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {promoCodes.map((code) => (
                <tr key={code.code} className="hover:bg-muted/50">
                  <td className="px-4 py-3">
                    <span className="font-mono font-semibold">{code.code}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-sm">
                      {code.type === 'free_forever' ? 'Lifetime' : 'Discount'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-sm">
                      {code.discount_percent ? `${code.discount_percent}%` : 'N/A'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-sm">
                      {code.current_uses}
                      {code.max_uses ? ` / ${code.max_uses}` : ' / ∞'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-sm">
                      {code.expires_at
                        ? new Date(code.expires_at).toLocaleDateString()
                        : 'Never'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`text-xs px-2 py-1 rounded-full ${
                        code.is_active
                          ? 'bg-green-100 text-green-700'
                          : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {code.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDelete(code.code)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <CreatePromoCodeDialog
        open={showCreateDialog}
        onClose={() => setShowCreateDialog(false)}
        onSuccess={() => {
          setShowCreateDialog(false);
          fetchPromoCodes();
        }}
      />
    </div>
  );
}

function CreatePromoCodeDialog({
  open,
  onClose,
  onSuccess,
}: {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [code, setCode] = useState('');
  const [type, setType] = useState<'discount' | 'free_forever'>('free_forever');
  const [discountPercent, setDiscountPercent] = useState('');
  const [maxUses, setMaxUses] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);

    try {
      const response = await fetch('/api/admin/promo-codes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: code.toUpperCase(),
          type,
          discount_percent: type === 'discount' ? parseInt(discountPercent) : null,
          max_uses: maxUses ? parseInt(maxUses) : null,
          expires_at: expiresAt || null,
        }),
      });

      if (response.ok) {
        onSuccess();
        // Reset form
        setCode('');
        setType('free_forever');
        setDiscountPercent('');
        setMaxUses('');
        setExpiresAt('');
      } else {
        const data = await response.json();
        alert(data.error || 'Failed to create promo code');
      }
    } catch (error) {
      console.error('Error creating promo code:', error);
      alert('Failed to create promo code');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create Promo Code</DialogTitle>
          <DialogDescription>
            Create a new promotional code for users to redeem
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-2">
              Code <span className="text-destructive">*</span>
            </label>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              className="w-full px-3 py-2 border border-border rounded-md font-mono"
              placeholder="SUMMER2025"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">
              Type <span className="text-destructive">*</span>
            </label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as 'discount' | 'free_forever')}
              className="w-full px-3 py-2 border border-border rounded-md"
            >
              <option value="free_forever">Lifetime Access</option>
              <option value="discount">Discount</option>
            </select>
          </div>

          {type === 'discount' && (
            <div>
              <label className="block text-sm font-medium mb-2">
                Discount Percent <span className="text-destructive">*</span>
              </label>
              <input
                type="number"
                value={discountPercent}
                onChange={(e) => setDiscountPercent(e.target.value)}
                className="w-full px-3 py-2 border border-border rounded-md"
                placeholder="50"
                min="1"
                max="100"
                required
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium mb-2">Max Uses</label>
            <input
              type="number"
              value={maxUses}
              onChange={(e) => setMaxUses(e.target.value)}
              className="w-full px-3 py-2 border border-border rounded-md"
              placeholder="Leave empty for unlimited"
              min="1"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">Expires At</label>
            <input
              type="date"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className="w-full px-3 py-2 border border-border rounded-md"
            />
          </div>

          <div className="flex gap-2 justify-end">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Creating...' : 'Create'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
