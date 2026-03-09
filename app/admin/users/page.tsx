'use client';

import { useEffect, useState, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Search, Crown, Download } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface User {
  user_id: string;
  email: string;
  display_name: string | null;
  subscription_tier: 'free' | 'pro' | 'lifetime' | 'ultra';
  role: 'user' | 'admin';
  created_at: string;
}

const TIERS = ['free', 'pro', 'lifetime', 'ultra'] as const;
const ROLES = ['user', 'admin'] as const;

export default function UsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [showExportDialog, setShowExportDialog] = useState(false);

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async (search?: string) => {
    setLoading(true);
    try {
      const url = search
        ? `/api/admin/users?search=${encodeURIComponent(search)}`
        : '/api/admin/users';

      const response = await fetch(url);
      if (response.ok) {
        const data = await response.json();
        setUsers(data.users);
      }
    } catch (error) {
      console.error('Error fetching users:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    fetchUsers(searchQuery);
  };

  const handleEditUser = (user: User) => {
    setSelectedUser(user);
    setShowEditDialog(true);
  };

  if (loading) {
    return <div className="text-center py-12">Loading...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold">Users</h2>
        <p className="text-muted-foreground mt-2">Manage user accounts and subscriptions</p>
      </div>

      <div className="flex gap-2 items-center">
        <form onSubmit={handleSearch} className="flex gap-2 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by email..."
              className="w-full pl-10 pr-4 py-2 border border-border rounded-md"
            />
          </div>
          <Button type="submit">Search</Button>
          {searchQuery && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setSearchQuery('');
                fetchUsers();
              }}
            >
              Clear
            </Button>
          )}
        </form>
        <Button variant="outline" onClick={() => setShowExportDialog(true)}>
          <Download className="h-4 w-4 mr-2" />
          Export
        </Button>
      </div>

      {users.length === 0 ? (
        <div className="text-center py-12 border border-dashed border-border rounded-lg">
          <p className="text-muted-foreground">No users found</p>
        </div>
      ) : (
        <div className="border border-border rounded-lg overflow-hidden">
          <table className="w-full">
            <thead className="bg-muted">
              <tr>
                <th className="text-left px-4 py-3 text-sm font-medium">Email</th>
                <th className="text-left px-4 py-3 text-sm font-medium">Display Name</th>
                <th className="text-left px-4 py-3 text-sm font-medium">Tier</th>
                <th className="text-left px-4 py-3 text-sm font-medium">Role</th>
                <th className="text-left px-4 py-3 text-sm font-medium">Joined</th>
                <th className="text-right px-4 py-3 text-sm font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {users.map((user) => (
                <tr key={user.user_id} className="hover:bg-muted/50">
                  <td className="px-4 py-3">
                    <span className="text-sm">{user.email}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-sm">
                      {user.display_name || <span className="text-muted-foreground">-</span>}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      {(user.subscription_tier === 'pro' || user.subscription_tier === 'lifetime' || user.subscription_tier === 'ultra') && (
                        <Crown className="h-4 w-4 text-yellow-500" />
                      )}
                      <span
                        className={`text-xs px-2 py-1 rounded-full ${
                          user.subscription_tier === 'ultra'
                            ? 'bg-blue-100 text-blue-700'
                            : user.subscription_tier === 'lifetime'
                            ? 'bg-purple-100 text-purple-700'
                            : user.subscription_tier === 'pro'
                            ? 'bg-yellow-100 text-yellow-700'
                            : 'bg-gray-100 text-gray-700'
                        }`}
                      >
                        {user.subscription_tier}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`text-xs px-2 py-1 rounded-full ${
                        user.role === 'admin'
                          ? 'bg-purple-100 text-purple-700'
                          : 'bg-gray-100 text-gray-700'
                      }`}
                    >
                      {user.role}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-sm">
                      {new Date(user.created_at).toLocaleDateString()}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleEditUser(user)}
                    >
                      Edit
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selectedUser && (
        <EditUserDialog
          open={showEditDialog}
          user={selectedUser}
          onClose={() => {
            setShowEditDialog(false);
            setSelectedUser(null);
          }}
          onSuccess={() => {
            setShowEditDialog(false);
            setSelectedUser(null);
            fetchUsers(searchQuery || undefined);
          }}
        />
      )}

      <ExportUsersDialog
        open={showExportDialog}
        onClose={() => setShowExportDialog(false)}
      />
    </div>
  );
}

function EditUserDialog({
  open,
  user,
  onClose,
  onSuccess,
}: {
  open: boolean;
  user: User;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [subscriptionTier, setSubscriptionTier] = useState<'free' | 'pro' | 'lifetime' | 'ultra'>(
    user.subscription_tier
  );
  const [role, setRole] = useState<'user' | 'admin'>(user.role);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);

    try {
      const updates: any = {};
      if (subscriptionTier !== user.subscription_tier) {
        updates.subscription_tier = subscriptionTier;
      }
      if (role !== user.role) {
        updates.role = role;
      }

      if (Object.keys(updates).length === 0) {
        onClose();
        return;
      }

      const response = await fetch(`/api/admin/users/${user.user_id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });

      if (response.ok) {
        onSuccess();
      } else {
        const data = await response.json();
        alert(data.error || 'Failed to update user');
      }
    } catch (error) {
      console.error('Error updating user:', error);
      alert('Failed to update user');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit User</DialogTitle>
          <DialogDescription>{user.email}</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-2">Subscription Tier</label>
            <select
              value={subscriptionTier}
              onChange={(e) => setSubscriptionTier(e.target.value as 'free' | 'pro' | 'lifetime')}
              className="w-full px-3 py-2 border border-border rounded-md"
            >
              <option value="free">Free</option>
              <option value="pro">Pro</option>
              <option value="lifetime">Lifetime</option>
              <option value="ultra">Ultra</option>
            </select>
            <p className="text-xs text-muted-foreground mt-1">
              Pro, Lifetime, and Ultra tiers remove all quotas and limits. Ultra also enables AI Chat.
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">Role</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as 'user' | 'admin')}
              className="w-full px-3 py-2 border border-border rounded-md"
            >
              <option value="user">User</option>
              <option value="admin">Admin</option>
            </select>
            <p className="text-xs text-muted-foreground mt-1">
              Admins have access to this admin panel
            </p>
          </div>

          <div className="flex gap-2 justify-end">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ExportUsersDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [selectedTiers, setSelectedTiers] = useState<Set<string>>(new Set(TIERS));
  const [selectedRoles, setSelectedRoles] = useState<Set<string>>(new Set(ROLES));
  const [since, setSince] = useState('');
  const [count, setCount] = useState<number | null>(null);
  const [loadingCount, setLoadingCount] = useState(false);

  const buildQueryParams = useCallback(() => {
    const params = new URLSearchParams();
    if (selectedTiers.size > 0 && selectedTiers.size < TIERS.length) {
      params.set('tier', Array.from(selectedTiers).join(','));
    }
    if (selectedRoles.size > 0 && selectedRoles.size < ROLES.length) {
      params.set('role', Array.from(selectedRoles).join(','));
    }
    if (since) {
      params.set('since', since);
    }
    return params;
  }, [selectedTiers, selectedRoles, since]);

  // Fetch count whenever filters change
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoadingCount(true);
    const params = buildQueryParams();
    params.set('count', 'true');
    fetch(`/api/admin/users/export?${params.toString()}`, { signal: controller.signal })
      .then((res) => res.json())
      .then((data) => setCount(data.count ?? null))
      .catch(() => {})
      .finally(() => setLoadingCount(false));
    return () => controller.abort();
  }, [open, buildQueryParams]);

  const toggleTier = (tier: string) => {
    setSelectedTiers((prev) => {
      const next = new Set(prev);
      if (next.has(tier)) next.delete(tier);
      else next.add(tier);
      return next;
    });
  };

  const toggleRole = (role: string) => {
    setSelectedRoles((prev) => {
      const next = new Set(prev);
      if (next.has(role)) next.delete(role);
      else next.add(role);
      return next;
    });
  };

  const handleExport = () => {
    const params = buildQueryParams();
    window.open(`/api/admin/users/export?${params.toString()}`, '_blank');
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Export Users</DialogTitle>
          <DialogDescription>Export user emails and data as CSV</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-2">Subscription Tier</label>
            <div className="flex flex-wrap gap-2">
              {TIERS.map((tier) => (
                <label key={tier} className="flex items-center gap-1.5 text-sm">
                  <input
                    type="checkbox"
                    checked={selectedTiers.has(tier)}
                    onChange={() => toggleTier(tier)}
                    className="rounded border-border"
                  />
                  <span className="capitalize">{tier}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">Role</label>
            <div className="flex flex-wrap gap-2">
              {ROLES.map((role) => (
                <label key={role} className="flex items-center gap-1.5 text-sm">
                  <input
                    type="checkbox"
                    checked={selectedRoles.has(role)}
                    onChange={() => toggleRole(role)}
                    className="rounded border-border"
                  />
                  <span className="capitalize">{role}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">Joined after (optional)</label>
            <input
              type="date"
              value={since}
              onChange={(e) => setSince(e.target.value)}
              className="w-full px-3 py-2 border border-border rounded-md text-sm"
            />
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-border">
            <span className="text-sm text-muted-foreground">
              {loadingCount
                ? 'Counting...'
                : count !== null
                  ? `${count} user${count !== 1 ? 's' : ''} match`
                  : ''}
            </span>
            <div className="flex gap-2">
              <Button variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button onClick={handleExport} disabled={count === 0}>
                <Download className="h-4 w-4 mr-2" />
                Export CSV
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
