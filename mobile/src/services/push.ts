import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { Platform } from 'react-native';

import { api } from '@/api/client';
import { config } from '@/config';
import { currentLanguage } from '@/i18n';

const TOKEN_KEY = 'nostos.pushToken';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

async function ensureChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('default', {
    name: 'Nostos 100.6',
    // eslint-disable-next-line import/namespace -- re-exported via `export *` from a .types module the resolver can't follow
    importance: Notifications.AndroidImportance.HIGH,
    lightColor: '#ED2227',
  });
}

export async function notificationPermission(): Promise<Notifications.PermissionStatus> {
  if (Platform.OS === 'web') return Notifications.PermissionStatus.UNDETERMINED;
  return (await Notifications.getPermissionsAsync()).status;
}

/**
 * Registers this device with the backend. Guests receive station news; signed-in users get
 * personalised alerts. Safe to call repeatedly (e.g. after signing in or out).
 */
export async function registerForPush(askPermission: boolean): Promise<boolean> {
  if (!Device.isDevice || Platform.OS === 'web') return false;
  await ensureChannel();
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted' && askPermission) status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return false;
  if (!config.easProjectId) return false;
  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: config.easProjectId });
    await AsyncStorage.setItem(TOKEN_KEY, token);
    await api('/api/devices', {
      method: 'POST',
      body: { pushToken: token, platform: Platform.OS, locale: currentLanguage(), appVersion: config.appVersion, stationNews: true },
    });
    return true;
  } catch {
    return false;
  }
}

export async function unregisterPush(): Promise<void> {
  const token = await AsyncStorage.getItem(TOKEN_KEY);
  if (!token) return;
  try {
    await api(`/api/devices/${encodeURIComponent(token)}`, { method: 'DELETE', auth: false });
  } catch {
    // Server prunes stale tokens automatically.
  }
}

/** Maps nostos://show/slug style links (used by push and the inbox) onto app routes. */
export function openDeepLink(url: string | null | undefined): void {
  if (!url) return;
  if (/^https?:\/\//.test(url)) {
    void import('expo-web-browser').then((browser) => browser.openBrowserAsync(url));
    return;
  }
  const path = url.replace(/^nostos:\/\//, '/').replace(/^\/+/, '/');
  router.push(path as never);
}

export function listenForNotificationTaps(): () => void {
  if (Platform.OS === 'web') return () => {};
  const handle = (response: Notifications.NotificationResponse | null) => {
    const url = response?.notification.request.content.data?.url;
    if (typeof url === 'string') openDeepLink(url);
  };
  const last = Notifications.getLastNotificationResponse();
  if (last) setTimeout(() => handle(last), 300);
  const subscription = Notifications.addNotificationResponseReceivedListener(handle);
  return () => subscription.remove();
}
