import { create } from 'zustand';

interface QuotaState {
  rightsUsed: number;
  bookmarksUsed: number;
  rightsLimit: number;
  bookmarksLimit: number;
  subscriptionTier: 'free' | 'pro' | 'lifetime' | 'ultra';
  setQuota: (rightsUsed: number, bookmarksUsed: number, subscriptionTier?: 'free' | 'pro' | 'lifetime' | 'ultra') => void;
}

export const useQuotaStore = create<QuotaState>((set) => ({
  rightsUsed: 0,
  bookmarksUsed: 0,
  rightsLimit: 10,
  bookmarksLimit: 5,
  subscriptionTier: 'free',
  setQuota: (rightsUsed, bookmarksUsed, subscriptionTier = 'free') =>
    set({ rightsUsed, bookmarksUsed, subscriptionTier }),
}));

interface AuthState {
  isAuthenticated: boolean;
  user: { id: string; email?: string } | null;
  setUser: (user: { id: string; email?: string } | null) => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  isAuthenticated: false,
  user: null,
  setUser: (user) => set({ user, isAuthenticated: !!user }),
}));
