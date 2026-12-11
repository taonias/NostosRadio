// Per-weight imports keep unused font files out of the app bundle.
import { Roboto_400Regular } from '@expo-google-fonts/roboto/400Regular';
import { Roboto_500Medium } from '@expo-google-fonts/roboto/500Medium';
import { Roboto_700Bold } from '@expo-google-fonts/roboto/700Bold';
import { Roboto_900Black } from '@expo-google-fonts/roboto/900Black';
import { RobotoMono_400Regular } from '@expo-google-fonts/roboto-mono/400Regular';
import { RobotoMono_500Medium } from '@expo-google-fonts/roboto-mono/500Medium';
import { RubikMonoOne_400Regular } from '@expo-google-fonts/rubik-mono-one/400Regular';
import NetInfo from '@react-native-community/netinfo';
import { focusManager, onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useState } from 'react';
import { AppState, Platform, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppConfig, useLive } from '@/api/hooks';
import { initAudio, updateLive } from '@/audio/engine';
import { MiniPlayer } from '@/components/MiniPlayer';
import { StreamErrorBanner, ToastHost } from '@/components/states';
import { UpdateRequired, isUpdateRequired } from '@/components/UpdateRequired';
import { listenForNotificationTaps, registerForPush } from '@/services/push';
import { useAuth } from '@/stores/auth';
import { useDownloads } from '@/stores/downloads';
import { useSettings } from '@/stores/settings';
import { colors, spacing, TAB_BAR_HEIGHT } from '@/theme';

void SplashScreen.preventAutoHideAsync();
SplashScreen.setOptions({ duration: 300, fade: true });
void SystemUI.setBackgroundColorAsync(colors.background);

onlineManager.setEventListener((setOnline) => NetInfo.addEventListener((state) => setOnline(state.isConnected !== false)));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 2, staleTime: 30_000, gcTime: 24 * 60 * 60_000 },
    mutations: { retry: 0 },
  },
});

function useAppFocus() {
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (status) => {
      if (Platform.OS !== 'web') focusManager.setFocused(status === 'active');
    });
    return () => subscription.remove();
  }, []);
}

function useSettingsHydrated(): boolean {
  const [hydrated, setHydrated] = useState(useSettings.persist.hasHydrated());
  useEffect(() => useSettings.persist.onFinishHydration(() => setHydrated(true)), []);
  return hydrated;
}

/** Keeps lock-screen metadata and the mini player in sync with what's on air. */
function LiveSync() {
  const { data } = useLive();
  useEffect(() => {
    if (data) updateLive(data);
  }, [data]);
  return null;
}

const HIDE_FLOATING_PLAYER = new Set(['(tabs)', 'player', 'queue', 'sleep-timer', 'onboarding', 'sign-in', 'chat', 'request-track', 'add-to-playlist', 'index']);

function FloatingOverlays() {
  const segments = useSegments();
  const insets = useSafeAreaInsets();
  const first = segments[0] ?? 'index';
  const onTabs = first === '(tabs)';
  const showPlayer = !HIDE_FLOATING_PLAYER.has(first);
  return (
    <>
      {showPlayer ? (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom }} pointerEvents="box-none">
          <StreamErrorBanner />
          <MiniPlayer />
        </View>
      ) : null}
      <ToastHost bottom={insets.bottom + (onTabs ? TAB_BAR_HEIGHT + 90 : showPlayer ? 90 : spacing.xl)} />
    </>
  );
}

function AppShell() {
  const config = useAppConfig();
  useAppFocus();
  useEffect(() => {
    void initAudio();
    useDownloads.getState().resume();
    void registerForPush(false);
    return listenForNotificationTaps();
  }, []);

  if (config.data && isUpdateRequired(config.data)) return <UpdateRequired config={config.data} />;

  return (
    <>
      <LiveSync />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background }, animation: 'slide_from_right' }}>
        <Stack.Screen name="index" options={{ animation: 'none' }} />
        <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
        <Stack.Screen name="onboarding" options={{ animation: 'fade', gestureEnabled: false }} />
        <Stack.Screen name="sign-in" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="player" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom', gestureEnabled: true, gestureDirection: 'vertical' }} />
        <Stack.Screen name="queue" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.6, 1], sheetGrabberVisible: true, sheetCornerRadius: 28 }} />
        <Stack.Screen name="sleep-timer" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.6], sheetGrabberVisible: true, sheetCornerRadius: 28 }} />
        <Stack.Screen name="request-track" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.7, 1], sheetGrabberVisible: true, sheetCornerRadius: 28 }} />
        <Stack.Screen name="add-to-playlist" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.6, 1], sheetGrabberVisible: true, sheetCornerRadius: 28 }} />
      </Stack>
      <FloatingOverlays />
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Roboto_400Regular,
    Roboto_500Medium,
    Roboto_700Bold,
    Roboto_900Black,
    RobotoMono_400Regular,
    RobotoMono_500Medium,
    RubikMonoOne_400Regular,
  });
  const authHydrated = useAuth((s) => s.hydrated);
  const settingsHydrated = useSettingsHydrated();
  const ready = (fontsLoaded || Boolean(fontError)) && authHydrated && settingsHydrated;

  useEffect(() => {
    void useAuth.getState().hydrate();
  }, []);

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.background }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <StatusBar style="light" />
          <AppShell />
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
