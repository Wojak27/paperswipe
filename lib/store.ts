import { create } from 'zustand';

interface QuotaState {
  rightsUsed: number;
  bookmarksUsed: number;
  rightsLimit: number;
  bookmarksLimit: number;
  setQuota: (rightsUsed: number, bookmarksUsed: number) => void;
}

export const useQuotaStore = create<QuotaState>((set) => ({
  rightsUsed: 0,
  bookmarksUsed: 0,
  rightsLimit: 10,
  bookmarksLimit: 5,
  setQuota: (rightsUsed, bookmarksUsed) => set({ rightsUsed, bookmarksUsed }),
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
