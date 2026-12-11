import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { create } from 'zustand';

import type { AuthResponse, AuthUser } from '@/api/types';

const SESSION_KEY = 'nostos.session';

/**
 * Keychain/Keystore on iOS and Android. expo-secure-store has no web implementation (its web module is empty),
 * so the browser build (used for local development) falls back to AsyncStorage.
 */
const sessionStorage = {
  get: (key: string) => (Platform.OS === 'web' ? AsyncStorage.getItem(key) : SecureStore.getItemAsync(key)),
  set: (key: string, value: string) => (Platform.OS === 'web' ? AsyncStorage.setItem(key, value) : SecureStore.setItemAsync(key, value)),
  remove: (key: string) => (Platform.OS === 'web' ? AsyncStorage.removeItem(key) : SecureStore.deleteItemAsync(key)),
};

type Session = {
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshToken: string;
  user: AuthUser;
};

type AuthState = {
  session: Session | null;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  setSession: (response: AuthResponse) => Promise<void>;
  updateUser: (user: Partial<AuthUser>) => void;
  clear: () => Promise<void>;
};

export const useAuth = create<AuthState>((set, get) => ({
  session: null,
  hydrated: false,
  hydrate: async () => {
    try {
      const raw = await sessionStorage.get(SESSION_KEY);
      set({ session: raw ? (JSON.parse(raw) as Session) : null, hydrated: true });
    } catch {
      set({ session: null, hydrated: true });
    }
  },
  setSession: async (response) => {
    const session: Session = {
      accessToken: response.accessToken,
      accessTokenExpiresAt: response.accessTokenExpiresAt,
      refreshToken: response.refreshToken,
      user: response.user,
    };
    set({ session });
    await sessionStorage.set(SESSION_KEY, JSON.stringify(session));
  },
  updateUser: (user) => {
    const session = get().session;
    if (!session) return;
    const next = { ...session, user: { ...session.user, ...user } };
    set({ session: next });
    void sessionStorage.set(SESSION_KEY, JSON.stringify(next));
  },
  clear: async () => {
    set({ session: null });
    await sessionStorage.remove(SESSION_KEY);
  },
}));

export const useIsSignedIn = () => useAuth((s) => s.session !== null);
export const useCurrentUser = () => useAuth((s) => s.session?.user ?? null);
