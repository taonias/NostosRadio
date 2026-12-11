import * as AppleAuthentication from 'expo-apple-authentication';
import type { QueryClient } from '@tanstack/react-query';
import { Platform } from 'react-native';

import { api } from '@/api/client';
import type { AuthResponse } from '@/api/types';
import { config } from '@/config';
import { currentLanguage } from '@/i18n';
import { useAuth } from '@/stores/auth';
import { useSettings } from '@/stores/settings';

import { registerForPush } from './push';

async function completeSignIn(response: AuthResponse): Promise<void> {
  await useAuth.getState().setSession(response);
  const { favoriteGenres, set } = useSettings.getState();
  if (response.user.isNew && favoriteGenres.length > 0) {
    try {
      await api('/api/me', { method: 'PATCH', body: { favoriteGenres, language: currentLanguage() } });
    } catch {
      // Genres can be edited later from the profile.
    }
  }
  if (response.user.language === 'el' || response.user.language === 'en') {
    if (!response.user.isNew) set({ language: response.user.language });
  }
  void registerForPush(false);
}

export async function isAppleSignInAvailable(): Promise<boolean> {
  return Platform.OS === 'ios' && (await AppleAuthentication.isAvailableAsync());
}

/** Returns false when the user cancels the Apple sheet. */
export async function signInWithApple(): Promise<boolean> {
  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
    });
    if (!credential.identityToken) throw new Error('Missing identity token');
    const response = await api<AuthResponse>('/api/auth/apple', {
      method: 'POST',
      auth: false,
      body: {
        identityToken: credential.identityToken,
        givenName: credential.fullName?.givenName ?? null,
        familyName: credential.fullName?.familyName ?? null,
        language: currentLanguage(),
      },
    });
    await completeSignIn(response);
    return true;
  } catch (error) {
    if ((error as { code?: string }).code === 'ERR_REQUEST_CANCELED') return false;
    throw error;
  }
}

export const isGoogleSignInConfigured = () => config.googleSignIn && Platform.OS !== 'web';

/** Returns false when the user cancels. The native module is only loaded when Google sign-in is configured. */
export async function signInWithGoogle(): Promise<boolean> {
  const { GoogleSignin, isSuccessResponse } = await import('@react-native-google-signin/google-signin');
  GoogleSignin.configure({ webClientId: config.googleWebClientId, iosClientId: config.googleIosClientId });
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const result = await GoogleSignin.signIn();
  if (!isSuccessResponse(result)) return false;
  const idToken = result.data.idToken;
  if (!idToken) throw new Error('Missing Google ID token');
  const response = await api<AuthResponse>('/api/auth/google', {
    method: 'POST',
    auth: false,
    body: { idToken, language: currentLanguage() },
  });
  await completeSignIn(response);
  return true;
}

export async function startEmailSignIn(email: string): Promise<void> {
  await api('/api/auth/email/start', { method: 'POST', auth: false, body: { email, language: currentLanguage() } });
}

export async function verifyEmailCode(email: string, code: string): Promise<void> {
  const response = await api<AuthResponse>('/api/auth/email/verify', {
    method: 'POST',
    auth: false,
    body: { email, code, language: currentLanguage() },
  });
  await completeSignIn(response);
}

function clearUserQueries(queryClient: QueryClient): void {
  queryClient.removeQueries({ queryKey: ['me'] });
  void queryClient.invalidateQueries();
}

export async function signOut(queryClient: QueryClient): Promise<void> {
  const session = useAuth.getState().session;
  if (session) {
    try {
      await api('/api/auth/logout', { method: 'POST', auth: false, body: { refreshToken: session.refreshToken } });
    } catch {
      // The local session is cleared regardless.
    }
  }
  if (isGoogleSignInConfigured()) {
    try {
      const { GoogleSignin } = await import('@react-native-google-signin/google-signin');
      await GoogleSignin.signOut();
    } catch {
      // Not signed in with Google.
    }
  }
  await useAuth.getState().clear();
  clearUserQueries(queryClient);
  void registerForPush(false);
}

export async function deleteAccount(queryClient: QueryClient): Promise<void> {
  await api('/api/me', { method: 'DELETE' });
  await useAuth.getState().clear();
  clearUserQueries(queryClient);
  void registerForPush(false);
}

export const signInCompleted = () => useAuth.getState().session !== null;
