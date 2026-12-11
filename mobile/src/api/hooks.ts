import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { config } from '@/config';
import { useIsSignedIn } from '@/stores/auth';

import { api } from './client';
import type {
  AppConfig,
  ChatMessage,
  Collection,
  Competition,
  Discover,
  EpisodeDetail,
  EpisodeSummary,
  Genre,
  InboxItem,
  Live,
  LiveTrack,
  Me,
  NotificationPreferences,
  Paged,
  Playlist,
  PlaylistSummary,
  PresenterDetail,
  Progress,
  Reminder,
  SavedTrack,
  ScheduleDay,
  SearchResult,
  ShowDetail,
  ShowSummary,
  StationEvent,
  Tag,
} from './types';

export const keys = {
  config: ['config'] as const,
  live: ['live'] as const,
  liveTracks: ['live', 'tracks'] as const,
  schedule: (from: string, days: number) => ['schedule', from, days] as const,
  show: (slug: string) => ['show', slug] as const,
  showEpisodes: (slug: string) => ['show', slug, 'episodes'] as const,
  episode: (id: string) => ['episode', id] as const,
  episodes: (params: object) => ['episodes', params] as const,
  discover: ['discover'] as const,
  genres: ['genres'] as const,
  genre: (slug: string) => ['genre', slug] as const,
  collection: (slug: string) => ['collection', slug] as const,
  host: (slug: string) => ['host', slug] as const,
  search: (q: string) => ['search', q] as const,
  competitions: ['competitions'] as const,
  events: ['events'] as const,
  chat: ['chat'] as const,
  me: ['me'] as const,
  follows: ['me', 'follows'] as const,
  likes: ['me', 'likes'] as const,
  savedTracks: ['me', 'saved-tracks'] as const,
  playlists: ['me', 'playlists'] as const,
  playlist: (id: string) => ['me', 'playlists', id] as const,
  progress: (inProgress: boolean) => ['me', 'progress', inProgress] as const,
  reminders: ['me', 'reminders'] as const,
  inbox: ['me', 'notifications'] as const,
};

// ---------- Public ----------

export const useAppConfig = () =>
  useQuery({ queryKey: keys.config, queryFn: () => api<AppConfig>('/api/config', { auth: false }), staleTime: 5 * 60_000 });

export const useLive = () =>
  useQuery({ queryKey: keys.live, queryFn: () => api<Live>('/api/live', { auth: false }), refetchInterval: config.livePollMs });

export const useLiveTracks = () =>
  useQuery({
    queryKey: keys.liveTracks,
    queryFn: () => api<LiveTrack[]>('/api/live/tracks', { auth: false, query: { limit: 50 } }),
    refetchInterval: config.livePollMs,
  });

export const useSchedule = (from: string, days = 7) =>
  useQuery({
    queryKey: keys.schedule(from, days),
    queryFn: () => api<ScheduleDay[]>('/api/schedule', { auth: false, query: { from, days } }),
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });

export const useShow = (slug: string | null | undefined) =>
  useQuery({ queryKey: keys.show(slug ?? ''), queryFn: () => api<ShowDetail>(`/api/shows/${slug}`), enabled: Boolean(slug) });

export const useShowEpisodes = (slug: string) =>
  useQuery({
    queryKey: keys.showEpisodes(slug),
    queryFn: () => api<Paged<EpisodeSummary>>(`/api/shows/${slug}/episodes`, { auth: false, query: { pageSize: 50 } }),
  });

export const useEpisode = (id: string | undefined) =>
  useQuery({ queryKey: keys.episode(id ?? ''), queryFn: () => api<EpisodeDetail>(`/api/episodes/${id}`), enabled: Boolean(id) });

export const useEpisodes = (params: { genre?: string; kind?: string; sort?: 'new' | 'popular' }) =>
  useQuery({
    queryKey: keys.episodes(params),
    queryFn: () => api<Paged<EpisodeSummary>>('/api/episodes', { auth: false, query: { ...params, pageSize: 40 } }),
  });

export const useDiscover = () => useQuery({ queryKey: keys.discover, queryFn: () => api<Discover>('/api/discover'), staleTime: 60_000 });

export const useGenres = () =>
  useQuery({ queryKey: keys.genres, queryFn: () => api<Tag[]>('/api/genres', { auth: false }), staleTime: 60 * 60_000 });

export const useGenre = (slug: string) =>
  useQuery({ queryKey: keys.genre(slug), queryFn: () => api<Genre>(`/api/genres/${slug}`, { auth: false }) });

export const useCollection = (slug: string) =>
  useQuery({ queryKey: keys.collection(slug), queryFn: () => api<Collection>(`/api/collections/${slug}`, { auth: false }) });

export const useHost = (slug: string) =>
  useQuery({ queryKey: keys.host(slug), queryFn: () => api<PresenterDetail>(`/api/hosts/${slug}`, { auth: false }) });

export const useSearch = (q: string) =>
  useQuery({
    queryKey: keys.search(q),
    queryFn: ({ signal }) => api<SearchResult>('/api/search', { auth: false, query: { q, limit: 20 }, signal }),
    enabled: q.trim().length >= 2,
    placeholderData: keepPreviousData,
  });

export const useCompetitions = () =>
  useQuery({ queryKey: keys.competitions, queryFn: () => api<Competition[]>('/api/competitions') });

export const useEvents = () => useQuery({ queryKey: keys.events, queryFn: () => api<StationEvent[]>('/api/events', { auth: false }) });

export const useChatHistory = () => useQuery({ queryKey: keys.chat, queryFn: () => api<ChatMessage[]>('/api/chat/messages') });

// ---------- Signed-in ----------

const useSignedInQuery = <T,>(queryKey: readonly unknown[], path: string, query?: Record<string, string | number | boolean>) => {
  const signedIn = useIsSignedIn();
  return useQuery({ queryKey, queryFn: () => api<T>(path, { query }), enabled: signedIn });
};

export const useMe = () => useSignedInQuery<Me>(keys.me, '/api/me');
export const useFollows = () => useSignedInQuery<ShowSummary[]>(keys.follows, '/api/me/follows');
export const useLikes = () => useSignedInQuery<EpisodeSummary[]>(keys.likes, '/api/me/likes');
export const useSavedTracks = () => useSignedInQuery<SavedTrack[]>(keys.savedTracks, '/api/me/saved-tracks');
export const usePlaylists = () => useSignedInQuery<PlaylistSummary[]>(keys.playlists, '/api/me/playlists');
export const usePlaylist = (id: string) => useSignedInQuery<Playlist>(keys.playlist(id), `/api/me/playlists/${id}`);
export const useProgress = (inProgress = false) =>
  useSignedInQuery<Progress[]>(keys.progress(inProgress), '/api/me/progress', inProgress ? { inProgress: true, limit: 20 } : { limit: 100 });
export const useReminders = () => useSignedInQuery<Reminder[]>(keys.reminders, '/api/me/reminders');
export const useInbox = () => useSignedInQuery<InboxItem[]>(keys.inbox, '/api/me/notifications');

export function useToggleFollow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ showId, follow }: { showId: string; slug: string; follow: boolean }) =>
      api(`/api/me/follows/${showId}`, { method: follow ? 'PUT' : 'DELETE' }),
    onMutate: ({ slug, follow }) => {
      qc.setQueryData<ShowDetail>(keys.show(slug), (show) =>
        show ? { ...show, isFollowing: follow, followerCount: show.followerCount + (follow ? 1 : -1) } : show,
      );
    },
    onSettled: (_data, _error, { slug }) => {
      void qc.invalidateQueries({ queryKey: keys.show(slug) });
      void qc.invalidateQueries({ queryKey: keys.follows });
      void qc.invalidateQueries({ queryKey: keys.me });
    },
  });
}

export function useToggleLike() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ episodeId, like }: { episodeId: string; like: boolean }) =>
      api(`/api/me/likes/${episodeId}`, { method: like ? 'PUT' : 'DELETE' }),
    onMutate: ({ episodeId, like }) => {
      qc.setQueryData<EpisodeDetail>(keys.episode(episodeId), (e) => (e ? { ...e, isLiked: like } : e));
    },
    onSettled: (_d, _e, { episodeId }) => {
      void qc.invalidateQueries({ queryKey: keys.episode(episodeId) });
      void qc.invalidateQueries({ queryKey: keys.likes });
    },
  });
}

export function useSetReminder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ showId, leadMinutes }: { showId: string; slug?: string; leadMinutes: number | null }) =>
      leadMinutes === null
        ? api(`/api/me/reminders/${showId}`, { method: 'DELETE' })
        : api(`/api/me/reminders/${showId}`, { method: 'PUT', body: { leadMinutes } }),
    onSettled: (_d, _e, { slug }) => {
      void qc.invalidateQueries({ queryKey: keys.reminders });
      if (slug) void qc.invalidateQueries({ queryKey: keys.show(slug) });
    },
  });
}

export function useSaveTrack() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (track: { artist: string; title: string; episodeId?: string | null }) =>
      api<SavedTrack>('/api/me/saved-tracks', { method: 'POST', body: track }),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.savedTracks }),
  });
}

export function useRemoveSavedTrack() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/api/me/saved-tracks/${id}`, { method: 'DELETE' }),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.savedTracks }),
  });
}

export function useCreatePlaylist() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => api<PlaylistSummary>('/api/me/playlists', { method: 'POST', body: { name } }),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.playlists }),
  });
}

export function useDeletePlaylist() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/api/me/playlists/${id}`, { method: 'DELETE' }),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.playlists }),
  });
}

export function usePlaylistItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ playlistId, episodeId, add }: { playlistId: string; episodeId: string; add: boolean }) =>
      api(`/api/me/playlists/${playlistId}/items/${episodeId}`, { method: add ? 'PUT' : 'DELETE' }),
    onSettled: (_d, _e, { playlistId }) => {
      void qc.invalidateQueries({ queryKey: keys.playlists });
      void qc.invalidateQueries({ queryKey: keys.playlist(playlistId) });
    },
  });
}

export function useClearHistory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api('/api/me/progress', { method: 'DELETE' }),
    onSettled: () => qc.invalidateQueries({ queryKey: ['me', 'progress'] }),
  });
}

export function useMarkRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids?: string[]) => api('/api/me/notifications/read', { method: 'POST', body: { ids: ids ?? null } }),
    onMutate: (ids) => {
      qc.setQueryData<InboxItem[]>(keys.inbox, (items) =>
        items?.map((item) => (!ids || ids.includes(item.id) ? { ...item, isRead: true } : item)),
      );
    },
    onSettled: () => qc.invalidateQueries({ queryKey: keys.inbox }),
  });
}

export function useUpdateMe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { displayName?: string; language?: string; favoriteGenres?: string[] }) =>
      api<Me>('/api/me', { method: 'PATCH', body }),
    onSuccess: (me) => qc.setQueryData(keys.me, me),
  });
}

export function useUpdatePreferences() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (prefs: NotificationPreferences) =>
      api<NotificationPreferences>('/api/me/notifications/preferences', { method: 'PUT', body: prefs }),
    onMutate: (prefs) => qc.setQueryData<Me>(keys.me, (me) => (me ? { ...me, notifications: prefs } : me)),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.me }),
  });
}

export function useEnterCompetition() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, answer }: { id: string; answer?: string }) =>
      api(`/api/competitions/${id}/enter`, { method: 'POST', body: { answer: answer ?? null } }),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.competitions }),
  });
}

export const useTrackRequest = () =>
  useMutation({
    mutationFn: ({ showId, ...body }: { showId: string; artist: string; title: string; message?: string }) =>
      api(`/api/shows/${showId}/requests`, { method: 'POST', body }),
  });

export const useReportMessage = () =>
  useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
      api(`/api/chat/messages/${id}/report`, { method: 'POST', body: { reason: reason ?? null } }),
  });

export function useBlockUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => api(`/api/me/blocks/${userId}`, { method: 'POST' }),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.chat }),
  });
}
