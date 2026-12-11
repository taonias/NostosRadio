import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { EpisodeSummary } from '@/api/types';
import { persistStorage } from '@/lib/storage';

export type LiveItem = {
  kind: 'live';
  title: string;
  subtitle: string;
  imageUrl: string | null;
  showSlug: string | null;
};

export type EpisodeItem = {
  kind: 'episode';
  episodeId: string;
  title: string;
  showTitle: string;
  showSlug: string;
  imageUrl: string | null;
  durationSeconds: number | null;
  isLocal: boolean;
};

export type PlaybackItem = LiveItem | EpisodeItem;

export type PlaybackStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'error';

export type SleepTimer = { endsAt: number; label: string; mode: 'minutes' | 'endOfShow' | 'endOfEpisode' } | null;

export type QueueItem = Pick<EpisodeSummary, 'id' | 'title' | 'imageUrl' | 'durationSeconds' | 'show' | 'publishedAt'>;

type PlayerState = {
  current: PlaybackItem | null;
  status: PlaybackStatus;
  buffering: boolean;
  position: number;
  duration: number;
  rate: number;
  error: string | null;
  reconnectAt: number | null;
  sleepTimer: SleepTimer;
  queue: QueueItem[];
  enqueue: (item: QueueItem, next?: boolean) => void;
  dequeue: (id: string) => void;
  moveToTop: (id: string) => void;
  clearQueue: () => void;
};

export const usePlayer = create<PlayerState>()(
  persist(
    (set) => ({
      current: null,
      status: 'idle',
      buffering: false,
      position: 0,
      duration: 0,
      rate: 1,
      error: null,
      reconnectAt: null,
      sleepTimer: null,
      queue: [],
      enqueue: (item, next = false) =>
        set((s) => {
          const rest = s.queue.filter((q) => q.id !== item.id);
          return { queue: next ? [item, ...rest] : [...rest, item] };
        }),
      dequeue: (id) => set((s) => ({ queue: s.queue.filter((q) => q.id !== id) })),
      moveToTop: (id) =>
        set((s) => {
          const item = s.queue.find((q) => q.id === id);
          return item ? { queue: [item, ...s.queue.filter((q) => q.id !== id)] } : s;
        }),
      clearQueue: () => set({ queue: [] }),
    }),
    {
      name: 'nostos.player',
      storage: persistStorage,
      partialize: (s) => ({ queue: s.queue, rate: s.rate }),
    },
  ),
);

export const toQueueItem = (e: QueueItem): QueueItem => ({
  id: e.id,
  title: e.title,
  imageUrl: e.imageUrl,
  durationSeconds: e.durationSeconds,
  show: e.show,
  publishedAt: e.publishedAt,
});
