import NetInfo from '@react-native-community/netinfo';
import { Directory, File, Paths } from 'expo-file-system';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { api } from '@/api/client';
import type { StreamInfo } from '@/api/types';
import { persistStorage } from '@/lib/storage';

import { useSettings } from './settings';

export type DownloadStatus = 'queued' | 'downloading' | 'done' | 'failed';

export type DownloadEntry = {
  episodeId: string;
  title: string;
  showTitle: string;
  showSlug: string;
  imageUrl: string | null;
  durationSeconds: number | null;
  status: DownloadStatus;
  progress: number;
  sizeBytes: number;
  fileUri: string | null;
  createdAt: number;
};

export type DownloadRequest = Pick<DownloadEntry, 'episodeId' | 'title' | 'showTitle' | 'showSlug' | 'imageUrl' | 'durationSeconds'>;

export class DownloadBlockedError extends Error {
  constructor(readonly reason: 'wifi' | 'notAllowed') {
    super(reason);
  }
}

type DownloadsState = {
  items: Record<string, DownloadEntry>;
  enqueue: (request: DownloadRequest) => Promise<void>;
  cancel: (episodeId: string) => void;
  remove: (episodeId: string) => void;
  retry: (episodeId: string) => void;
  resume: () => void;
};

const controllers = new Map<string, AbortController>();
let running = false;

function downloadsDirectory(): Directory {
  const dir = new Directory(Paths.document, 'downloads');
  if (!dir.exists) dir.create({ idempotent: true, intermediates: true });
  return dir;
}

export const useDownloads = create<DownloadsState>()(
  persist(
    (set, get) => {
      const patch = (episodeId: string, changes: Partial<DownloadEntry>) =>
        set((s) => (s.items[episodeId] ? { items: { ...s.items, [episodeId]: { ...s.items[episodeId], ...changes } } } : s));

      async function pump(): Promise<void> {
        if (running) return;
        running = true;
        try {
          for (;;) {
            const next = Object.values(get().items)
              .filter((d) => d.status === 'queued')
              .sort((a, b) => a.createdAt - b.createdAt)[0];
            if (!next) return;
            await download(next.episodeId);
          }
        } finally {
          running = false;
        }
      }

      async function download(episodeId: string): Promise<void> {
        const controller = new AbortController();
        controllers.set(episodeId, controller);
        patch(episodeId, { status: 'downloading', progress: 0 });
        try {
          const stream = await api<StreamInfo>(`/api/episodes/${episodeId}/stream`, { auth: false });
          if (!stream.allowDownload) throw new DownloadBlockedError('notAllowed');
          const destination = new File(downloadsDirectory(), `${episodeId}.mp3`);
          const file = await File.downloadFileAsync(stream.url, destination, {
            idempotent: true,
            signal: controller.signal,
            onProgress: ({ bytesWritten, totalBytes }) => {
              if (totalBytes > 0) patch(episodeId, { progress: bytesWritten / totalBytes, sizeBytes: totalBytes });
            },
          });
          patch(episodeId, { status: 'done', progress: 1, fileUri: file.uri, sizeBytes: file.size || get().items[episodeId]?.sizeBytes || 0 });
        } catch {
          if (controller.signal.aborted) return;
          patch(episodeId, { status: 'failed' });
        } finally {
          controllers.delete(episodeId);
        }
      }

      return {
        items: {},
        enqueue: async (request) => {
          if (useSettings.getState().downloadWifiOnly) {
            const net = await NetInfo.fetch();
            if (net.type !== 'wifi' && net.type !== 'ethernet') throw new DownloadBlockedError('wifi');
          }
          set((s) => ({
            items: {
              ...s.items,
              [request.episodeId]: { ...request, status: 'queued', progress: 0, sizeBytes: 0, fileUri: null, createdAt: Date.now() },
            },
          }));
          void pump();
        },
        cancel: (episodeId) => {
          controllers.get(episodeId)?.abort();
          get().remove(episodeId);
        },
        remove: (episodeId) => {
          controllers.get(episodeId)?.abort();
          const entry = get().items[episodeId];
          if (entry?.fileUri) {
            try {
              const file = new File(entry.fileUri);
              if (file.exists) file.delete();
            } catch {
              // The file may already be gone; the entry is still removed.
            }
          }
          set((s) => {
            const { [episodeId]: _removed, ...rest } = s.items;
            return { items: rest };
          });
        },
        retry: (episodeId) => {
          patch(episodeId, { status: 'queued', progress: 0 });
          void pump();
        },
        resume: () => {
          for (const entry of Object.values(get().items)) {
            if (entry.status === 'downloading') patch(entry.episodeId, { status: 'queued' });
            if (entry.status === 'done' && entry.fileUri && !new File(entry.fileUri).exists) patch(entry.episodeId, { status: 'queued', fileUri: null });
          }
          void pump();
        },
      };
    },
    { name: 'nostos.downloads', storage: persistStorage, partialize: (s) => ({ items: s.items }) },
  ),
);

export function localFileFor(episodeId: string): string | null {
  const entry = useDownloads.getState().items[episodeId];
  if (entry?.status !== 'done' || !entry.fileUri) return null;
  return new File(entry.fileUri).exists ? entry.fileUri : null;
}
