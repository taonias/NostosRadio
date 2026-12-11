import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { persistStorage } from '@/lib/storage';

export type Language = 'el' | 'en';
export type StreamQuality = 'auto' | 'standard' | 'high';

export type RecentItem = {
  episodeId: string;
  title: string;
  showTitle: string;
  imageUrl: string | null;
  positionSeconds: number;
  durationSeconds: number | null;
  playedAt: number;
};

type SettingsState = {
  language: Language | null;
  onboarded: boolean;
  favoriteGenres: string[];
  streamQuality: StreamQuality;
  dataSaver: boolean;
  autoplay: boolean;
  reduceMotion: boolean;
  haptics: boolean;
  downloadWifiOnly: boolean;
  deleteAfterPlaying: boolean;
  sleepFade: boolean;
  recent: RecentItem[];
  set: (patch: Partial<Omit<SettingsState, 'set' | 'remember' | 'clearRecent'>>) => void;
  remember: (item: RecentItem) => void;
  clearRecent: () => void;
};

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      language: null,
      onboarded: false,
      favoriteGenres: [],
      streamQuality: 'auto',
      dataSaver: true,
      autoplay: true,
      reduceMotion: false,
      haptics: true,
      downloadWifiOnly: true,
      deleteAfterPlaying: false,
      sleepFade: true,
      recent: [],
      set: (patch) => set(patch),
      remember: (item) =>
        set((state) => ({ recent: [item, ...state.recent.filter((r) => r.episodeId !== item.episodeId)].slice(0, 20) })),
      clearRecent: () => set({ recent: [] }),
    }),
    { name: 'nostos.settings', storage: persistStorage, version: 1 },
  ),
);
