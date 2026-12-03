import { create } from 'zustand';
import { User } from '../types';

interface AuthState {
  user: User | null;
  accessToken: string | null;
  isBootstrapped: boolean;
  theme: 'dark' | 'light';
  setAuth: (user: User, accessToken: string) => void;
  setAccessToken: (accessToken: string) => void;
  setUser: (user: User) => void;
  clearAuth: () => void;
  setBootstrapped: (val: boolean) => void;
  toggleTheme: () => void;
}

const initialTheme =
  (typeof window !== 'undefined' &&
    (localStorage.getItem('gossipe_theme') as 'dark' | 'light' | null)) ||
  'dark';

if (typeof document !== 'undefined') {
  document.documentElement.classList.toggle('dark', initialTheme === 'dark');
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  accessToken: null,
  isBootstrapped: false,
  theme: initialTheme,
  setAuth: (user, accessToken) => set({ user, accessToken, isBootstrapped: true }),
  setAccessToken: (accessToken) => set({ accessToken }),
  setUser: (user) => set({ user }),
  clearAuth: () => set({ user: null, accessToken: null, isBootstrapped: true }),
  setBootstrapped: (val) => set({ isBootstrapped: val }),
  toggleTheme: () =>
    set((state) => {
      const next = state.theme === 'dark' ? 'light' : 'dark';
      localStorage.setItem('gossipe_theme', next);
      document.documentElement.classList.toggle('dark', next === 'dark');
      return { theme: next };
    }),
}));

