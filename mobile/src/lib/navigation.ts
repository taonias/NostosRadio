import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Platform, Share } from 'react-native';

import type { Pick } from '@/api/types';

export function openPick(pick: Pick): void {
  switch (pick.targetType) {
    case 'episode':
      router.push(`/episode/${pick.target}`);
      break;
    case 'show':
      router.push(`/show/${pick.target}`);
      break;
    case 'collection':
      router.push(`/collection/${pick.target}`);
      break;
    case 'url':
      void WebBrowser.openBrowserAsync(pick.target);
      break;
  }
}

export function openUrl(url: string | null | undefined): void {
  if (url) void WebBrowser.openBrowserAsync(url);
}

export function share(title: string, url?: string | null): void {
  const message = url ? `${title} — ${url}` : title;
  void Share.share(Platform.OS === 'ios' && url ? { message: title, url } : { message, title });
}
