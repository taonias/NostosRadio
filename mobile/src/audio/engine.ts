import NetInfo from '@react-native-community/netinfo';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer, type AudioStatus } from 'expo-audio';

import { api } from '@/api/client';
import type { EpisodeSummary, Live, StreamInfo } from '@/api/types';
import { config } from '@/config';
import { translate } from '@/i18n';
import { useAuth } from '@/stores/auth';
import { localFileFor, useDownloads } from '@/stores/downloads';
import { useSettings } from '@/stores/settings';
import { toast } from '@/stores/toast';

import { usePlayer, type EpisodeItem, type LiveItem, type QueueItem } from './store';

const STATION = 'Nostos 100.6';
const RECONNECT_DELAY_MS = 5_000;
const FADE_MS = 30_000;

let player: AudioPlayer | null = null;
let liveSnapshot: Live | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
let sleepInterval: ReturnType<typeof setInterval> | undefined;
let lastProgressSync = 0;
let pendingSeek: number | null = null;
let loadToken = 0;

type EpisodeInput = Pick<EpisodeSummary, 'id' | 'title' | 'imageUrl' | 'durationSeconds' | 'show'>;

let initPromise: Promise<AudioPlayer> | null = null;

export function initAudio(): Promise<AudioPlayer> {
  initPromise ??= (async () => {
    await setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix' });
    const created = createAudioPlayer(null, { updateInterval: 500 });
    created.addListener('playbackStatusUpdate', onStatus);
    player = created;
    return created;
  })();
  return initPromise;
}

// ---------- Live ----------

async function liveStreamUrl(live: Live | null): Promise<string> {
  const { streamQuality, dataSaver } = useSettings.getState();
  const high = live?.hlsStreamUrl ?? live?.streamUrl;
  const low = live?.lowBandwidthStreamUrl;
  if (!high) {
    const cfg = await api<{ stream: { liveUrl: string; lowBandwidthUrl: string | null } }>('/api/config', { auth: false });
    return cfg.stream.liveUrl;
  }
  if (!low || streamQuality === 'high') return high;
  if (streamQuality === 'standard') return low;
  if (!dataSaver) return high;
  const net = await NetInfo.fetch();
  return net.type === 'cellular' ? low : high;
}

function liveItem(live: Live | null): LiveItem {
  const show = live?.show;
  const t = translate();
  return {
    kind: 'live',
    title: show?.title ?? STATION,
    subtitle: show?.hosts.length ? `${STATION} · ${show.hosts.join(', ')}` : `${STATION} · ${t.common.live}`,
    imageUrl: show?.imageUrl ?? null,
    showSlug: show?.showSlug ?? null,
  };
}

function liveMetadata(live: Live | null) {
  const item = liveItem(live);
  const track = live?.nowPlaying;
  return {
    title: track ? (track.artist ? `${track.artist} — ${track.title}` : track.title) : item.title,
    artist: track ? `${item.title} · ${STATION}` : item.subtitle,
    albumTitle: STATION,
    artworkUrl: item.imageUrl ?? undefined,
  };
}

export async function playLive(live: Live | null = liveSnapshot): Promise<void> {
  const token = ++loadToken;
  const p = await initAudio();
  clearTimeout(reconnectTimer);
  await saveProgress(true);
  usePlayer.setState({ current: liveItem(live), status: 'loading', error: null, reconnectAt: null, position: 0, duration: 0 });
  try {
    const url = await liveStreamUrl(live);
    if (token !== loadToken) return;
    p.replace({ uri: url });
    p.setPlaybackRate(1);
    p.play();
    p.setActiveForLockScreen(true, liveMetadata(live), { isLiveStream: true });
  } catch {
    if (token === loadToken) onStreamFailure();
  }
}

/** Called whenever fresh /api/live data arrives so the lock screen and mini player stay in sync. */
export function updateLive(live: Live): void {
  liveSnapshot = live;
  const { current } = usePlayer.getState();
  if (current?.kind !== 'live') return;
  const next = liveItem(live);
  if (next.title !== current.title || next.subtitle !== current.subtitle || next.imageUrl !== current.imageUrl) {
    usePlayer.setState({ current: next });
  }
  player?.updateLockScreenMetadata(liveMetadata(live));
}

function onStreamFailure(): void {
  const { current } = usePlayer.getState();
  const t = translate();
  if (current?.kind !== 'live') {
    usePlayer.setState({ status: 'error', error: t.common.somethingWrong });
    return;
  }
  const reconnectAt = Date.now() + RECONNECT_DELAY_MS;
  usePlayer.setState({ status: 'error', error: t.stream.interrupted, reconnectAt });
  clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(() => void playLive(), RECONNECT_DELAY_MS);
}

// ---------- On demand ----------

export async function playEpisode(episode: EpisodeInput, options: { startAt?: number | null } = {}): Promise<void> {
  const token = ++loadToken;
  const p = await initAudio();
  clearTimeout(reconnectTimer);
  await saveProgress(true);

  const localUri = localFileFor(episode.id);
  const item: EpisodeItem = {
    kind: 'episode',
    episodeId: episode.id,
    title: episode.title,
    showTitle: episode.show.title,
    showSlug: episode.show.slug,
    imageUrl: episode.imageUrl ?? episode.show.imageUrl,
    durationSeconds: episode.durationSeconds,
    isLocal: Boolean(localUri),
  };
  usePlayer.setState({ current: item, status: 'loading', error: null, reconnectAt: null, position: 0, duration: episode.durationSeconds ?? 0 });
  usePlayer.getState().dequeue(episode.id);

  try {
    const uri = localUri ?? (await api<StreamInfo>(`/api/episodes/${episode.id}/stream`, { auth: false })).url;
    if (token !== loadToken) return;
    const resumeAt = options.startAt ?? useSettings.getState().recent.find((r) => r.episodeId === episode.id)?.positionSeconds ?? 0;
    const duration = episode.durationSeconds ?? 0;
    pendingSeek = resumeAt > 5 && (!duration || resumeAt < duration - 30) ? resumeAt : null;
    p.replace({ uri });
    p.setPlaybackRate(usePlayer.getState().rate);
    p.play();
    p.setActiveForLockScreen(
      true,
      { title: item.title, artist: item.showTitle, albumTitle: STATION, artworkUrl: item.imageUrl ?? undefined },
      { showSeekBackward: true, showSeekForward: true },
    );
    rememberRecent();
  } catch {
    if (token !== loadToken) return;
    usePlayer.setState({ status: 'error', error: translate().player.unavailable });
    toast(translate().player.unavailable);
  }
}

export async function playQueueItem(item: QueueItem): Promise<void> {
  await playEpisode(item);
}

// ---------- Transport ----------

export function togglePlayback(): void {
  const { current, status } = usePlayer.getState();
  if (!current) {
    void playLive();
    return;
  }
  if (status === 'playing' || status === 'loading') pause();
  else resume();
}

export function pause(): void {
  player?.pause();
  void saveProgress(true);
}

export function resume(): void {
  const { current, status } = usePlayer.getState();
  if (current?.kind === 'live') {
    // Rejoin the live edge instead of resuming a stale buffer.
    void playLive();
    return;
  }
  if (status === 'error' && current?.kind === 'episode') {
    void playEpisode({ id: current.episodeId, title: current.title, imageUrl: current.imageUrl, durationSeconds: current.durationSeconds, show: { id: '', slug: current.showSlug, title: current.showTitle, imageUrl: current.imageUrl } });
    return;
  }
  player?.play();
}

export function stop(): void {
  ++loadToken;
  clearTimeout(reconnectTimer);
  void saveProgress(true);
  player?.pause();
  player?.clearLockScreenControls();
  cancelSleepTimer();
  usePlayer.setState({ current: null, status: 'idle', position: 0, duration: 0, error: null, reconnectAt: null });
}

export function seekTo(seconds: number): void {
  const { duration } = usePlayer.getState();
  const target = Math.max(0, duration > 0 ? Math.min(seconds, duration - 1) : seconds);
  usePlayer.setState({ position: target });
  void player?.seekTo(target);
}

export function seekBy(delta: number): void {
  seekTo(usePlayer.getState().position + delta);
}

export function setRate(rate: number): void {
  usePlayer.setState({ rate });
  if (usePlayer.getState().current?.kind === 'episode') player?.setPlaybackRate(rate);
}

export function retryStream(): void {
  clearTimeout(reconnectTimer);
  const { current } = usePlayer.getState();
  if (current?.kind === 'live') void playLive();
  else resume();
}

// ---------- Status, progress and queue ----------

function onStatus(status: AudioStatus): void {
  const state = usePlayer.getState();
  if (!state.current) return;

  if (status.error) {
    onStreamFailure();
    return;
  }

  if (pendingSeek !== null && status.isLoaded) {
    const target = pendingSeek;
    pendingSeek = null;
    void player?.seekTo(target);
  }

  const next: Partial<ReturnType<typeof usePlayer.getState>> = {
    buffering: status.isBuffering,
    position: status.currentTime,
    duration: state.current.kind === 'episode' ? status.duration || state.duration : 0,
  };
  if (status.playing) next.status = 'playing';
  else if (status.isLoaded && !status.isBuffering && state.status !== 'error') next.status = 'paused';
  if (status.playing && state.status === 'error') {
    next.error = null;
    next.reconnectAt = null;
  }
  usePlayer.setState(next);

  if (state.current.kind === 'episode') {
    if (status.didJustFinish) void onEpisodeFinished(state.current);
    else if (status.playing && Date.now() - lastProgressSync > config.progressSyncMs) void saveProgress(false);
  }
}

async function onEpisodeFinished(item: EpisodeItem): Promise<void> {
  await saveProgress(true, true);
  if (useSettings.getState().deleteAfterPlaying) useDownloads.getState().remove(item.episodeId);
  const [next] = usePlayer.getState().queue;
  if (next && useSettings.getState().autoplay) {
    await playEpisode(next, { startAt: 0 });
    return;
  }
  usePlayer.setState({ status: 'paused', position: 0 });
}

function rememberRecent(): void {
  const { current, position, duration } = usePlayer.getState();
  if (current?.kind !== 'episode') return;
  useSettings.getState().remember({
    episodeId: current.episodeId,
    title: current.title,
    showTitle: current.showTitle,
    imageUrl: current.imageUrl,
    positionSeconds: Math.floor(position),
    durationSeconds: duration > 0 ? Math.floor(duration) : current.durationSeconds,
    playedAt: Date.now(),
  });
}

async function saveProgress(force: boolean, completed = false): Promise<void> {
  const { current, position, duration } = usePlayer.getState();
  if (current?.kind !== 'episode') return;
  if (!force && Date.now() - lastProgressSync < config.progressSyncMs) return;
  lastProgressSync = Date.now();
  rememberRecent();
  if (!useAuth.getState().session || (position < 1 && !completed)) return;
  try {
    await api(`/api/me/progress/${current.episodeId}`, {
      method: 'PUT',
      body: {
        positionSeconds: Math.floor(completed ? duration : position),
        durationSeconds: duration > 0 ? Math.floor(duration) : current.durationSeconds,
        completed: completed || null,
      },
    });
  } catch {
    // Progress is retried on the next sync tick; local history already has it.
  }
}

// ---------- Sleep timer ----------

export function startSleepTimer(mode: 'minutes' | 'endOfShow' | 'endOfEpisode', minutes: number, label: string): void {
  const { current, position, duration, rate } = usePlayer.getState();
  let endsAt = Date.now() + minutes * 60_000;
  if (mode === 'endOfShow' && liveSnapshot?.show) endsAt = Date.parse(liveSnapshot.show.endsAt);
  if (mode === 'endOfEpisode' && current?.kind === 'episode' && duration > 0) endsAt = Date.now() + ((duration - position) / rate) * 1000;
  usePlayer.setState({ sleepTimer: { endsAt, label, mode } });
  clearInterval(sleepInterval);
  sleepInterval = setInterval(tickSleepTimer, 1000);
}

export function cancelSleepTimer(): void {
  clearInterval(sleepInterval);
  sleepInterval = undefined;
  if (player) player.volume = 1;
  usePlayer.setState({ sleepTimer: null });
}

function tickSleepTimer(): void {
  const timer = usePlayer.getState().sleepTimer;
  if (!timer || !player) return cancelSleepTimer();
  const remaining = timer.endsAt - Date.now();
  if (remaining <= 0) {
    pause();
    cancelSleepTimer();
    return;
  }
  if (useSettings.getState().sleepFade && remaining < FADE_MS) player.volume = Math.max(0, remaining / FADE_MS);
}
