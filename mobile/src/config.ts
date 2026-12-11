import Constants from 'expo-constants';

function resolveApiUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL;
  if (configured) return configured.replace(/\/+$/, '');
  // In development, fall back to the machine running Metro so physical devices can reach the local API.
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return `http://${host ?? 'localhost'}:5080`;
}

export const config = {
  apiUrl: resolveApiUrl(),
  appVersion: Constants.expoConfig?.version ?? '1.0.0',
  easProjectId: (Constants.expoConfig?.extra?.eas?.projectId as string | undefined) ?? Constants.easConfig?.projectId,
  googleSignIn: Boolean(Constants.expoConfig?.extra?.googleSignIn),
  googleWebClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
  googleIosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
  /** How often the live endpoint is polled while the app is in the foreground. */
  livePollMs: 20_000,
  /** How often on-demand listening progress is saved to the server. */
  progressSyncMs: 15_000,
  /** "Find this track" opens this URL with the query appended. */
  trackSearchUrl: process.env.EXPO_PUBLIC_TRACK_SEARCH_URL ?? 'https://music.youtube.com/search?q=',
} as const;
