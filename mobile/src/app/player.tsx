import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';

import { useAppConfig, useEpisode, useLive, useShow, useToggleFollow, useToggleLike } from '@/api/hooks';
import { cancelSleepTimer, playLive, seekBy, seekTo, setRate, togglePlayback } from '@/audio/engine';
import { usePlayer, type EpisodeItem, type LiveItem } from '@/audio/store';
import { Artwork } from '@/components/Artwork';
import {
  ArrowClockwise,
  ArrowCounterClockwise,
  ChatCircle,
  Check,
  DotsThree,
  Heart,
  MusicNote,
  Pause,
  Play,
  Queue,
  ShareNetwork,
  Timer,
} from '@/components/icons';
import { DownloadButton } from '@/components/rows';
import { Header, Screen } from '@/components/Screen';
import { AppText, Button, IconButton, LiveBadge } from '@/components/ui';
import { Waveform } from '@/components/Waveform';
import { fmt, useT } from '@/i18n';
import { formatClock, formatCount, formatTime } from '@/lib/format';
import { useNow } from '@/lib/useNow';
import { useIsSignedIn } from '@/stores/auth';
import { useSettings } from '@/stores/settings';
import { colors, fonts, radius, spacing } from '@/theme';

const SPEEDS = [1, 1.25, 1.5, 2, 0.75];

function useCountdown(endsAt: number | null | undefined) {
  const now = useNow(1000, Boolean(endsAt));
  return endsAt ? Math.max(0, (endsAt - now) / 1000) : 0;
}

function BigPlayButton() {
  const { t } = useT();
  const status = usePlayer((s) => s.status);
  const playing = status === 'playing' || status === 'loading';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={playing ? t.common.pause : t.common.play}
      onPress={togglePlayback}
      style={({ pressed }) => [styles.bigPlay, pressed && { transform: [{ scale: 0.96 }] }]}
    >
      {playing ? <Pause size={40} color={colors.text} weight="fill" /> : <Play size={40} color={colors.text} weight="fill" />}
    </Pressable>
  );
}

function SleepButton() {
  const { t } = useT();
  const timer = usePlayer((s) => s.sleepTimer);
  const remaining = useCountdown(timer?.endsAt);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.player.sleepTimer}
      onPress={() => router.push('/sleep-timer')}
      onLongPress={cancelSleepTimer}
      style={styles.sideControl}
    >
      <Timer size={28} color={timer ? colors.accentText : colors.text} />
      {timer ? <Text style={styles.timerLabel}>{formatClock(remaining)}</Text> : null}
    </Pressable>
  );
}

function LivePlayer({ item }: { item: LiveItem }) {
  const { t, locale } = useT();
  const live = useLive();
  const appConfig = useAppConfig();
  const signedIn = useIsSignedIn();
  const status = usePlayer((s) => s.status);
  const quality = useSettings((s) => s.streamQuality);
  const setSettings = useSettings((s) => s.set);
  const show = live.data?.show;
  const next = live.data?.next;
  const slug = show?.showSlug ?? item.showSlug ?? '';
  const showDetail = useShow(slug);
  const toggleFollow = useToggleFollow();
  const following = showDetail.data?.isFollowing ?? false;
  const nowPlaying = live.data?.nowPlaying;
  const hasLowBandwidth = Boolean(live.data?.lowBandwidthStreamUrl);
  const chatEnabled = appConfig.data?.features.chat ?? false;

  return (
    <>
      <View style={styles.artworkWrap}>
        <Artwork uri={show?.imageUrl ?? item.imageUrl} seed={slug || 'live'} radius={radius.xl} label={show?.title ?? item.title} />
        <View style={styles.artworkBadge}>
          <LiveBadge label={t.common.live} small />
        </View>
      </View>

      <View style={styles.titleRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title} numberOfLines={2}>
            {show?.title ?? item.title}
          </Text>
          <AppText variant="caption" numberOfLines={1} style={{ fontSize: 15 }}>
            {show?.hosts.length ? fmt(t.common.with, { hosts: show.hosts.join(', ') }) : 'Nostos 100.6'}
          </AppText>
        </View>
        {show?.showId ? (
          <IconButton
            icon={Heart}
            label={following ? t.common.following : t.common.follow}
            size={28}
            weight={following ? 'fill' : 'regular'}
            color={following ? colors.accentText : colors.text}
            onPress={() => (signedIn ? toggleFollow.mutate({ showId: show.showId!, slug, follow: !following }) : router.push('/sign-in'))}
          />
        ) : null}
      </View>

      <View style={styles.nowNext}>
        <Pressable style={styles.nowNextCard} onPress={() => slug && router.push(`/show/${slug}`)} accessibilityRole="button">
          <Text style={styles.nowNextLabel}>
            {t.player.now.toUpperCase()}
            {show ? ` · ${formatTime(show.startsAt, locale)}–${formatTime(show.endsAt, locale)}` : ''}
          </Text>
          <Text style={styles.nowNextTitle} numberOfLines={1}>
            {show?.title ?? 'Nostos 100.6'}
          </Text>
        </Pressable>
        <Pressable style={styles.nowNextCard} onPress={() => next?.showSlug && router.push(`/show/${next.showSlug}`)} accessibilityRole="button">
          <Text style={styles.nowNextLabel}>
            {t.player.next.toUpperCase()}
            {next ? ` · ${formatTime(next.startsAt, locale)}` : ''}
          </Text>
          <Text style={styles.nowNextTitle} numberOfLines={1}>
            {next?.title ?? '—'}
          </Text>
        </Pressable>
      </View>

      <Waveform playing={status === 'playing'} bars={44} progress={0.6} style={{ marginTop: spacing.lg }} />
      <Pressable style={styles.trackRow} onPress={() => router.push('/tracklist/live')} accessibilityRole="button" accessibilityLabel={t.player.tracklist}>
        <MusicNote size={16} color={colors.textMuted} />
        <Text style={styles.trackText} numberOfLines={1}>
          {nowPlaying ? (nowPlaying.artist ? `${nowPlaying.artist} — ${nowPlaying.title}` : nowPlaying.title) : t.player.playingLive}
        </Text>
        <LiveBadge label={t.common.live} small />
      </Pressable>

      <View style={styles.controls}>
        <SleepButton />
        <View style={styles.sideControl} />
        <BigPlayButton />
        <IconButton icon={Queue} label={t.player.queue} size={28} onPress={() => router.push('/queue')} />
        <IconButton icon={MusicNote} label={t.player.tracklist} size={28} onPress={() => router.push('/tracklist/live')} />
      </View>

      <View style={styles.pills}>
        {hasLowBandwidth ? (
          <Button
            compact
            variant="surface"
            label={quality === 'standard' ? t.player.qualityLow : t.player.qualityHigh}
            accessibilityLabel={t.player.quality}
            onPress={() => {
              setSettings({ streamQuality: quality === 'standard' ? 'high' : 'standard' });
              void playLive(live.data ?? null);
            }}
          />
        ) : null}
        {chatEnabled ? (
          <Button compact variant="surface" icon={ChatCircle} label={live.data?.listeners ? `${t.player.chat} ${formatCount(live.data.listeners, locale)}` : t.player.chat} onPress={() => router.push('/chat')} />
        ) : null}
        <IconButton
          icon={ShareNetwork}
          label={t.common.share}
          onPress={() => void Share.share({ message: `${show?.title ?? 'Nostos 100.6'} — ${t.common.liveNow} · ${appConfig.data?.station.websiteUrl ?? 'https://nostosradio.gr'}` })}
        />
      </View>
    </>
  );
}

function Scrubber() {
  const { t } = useT();
  const position = usePlayer((s) => s.position);
  const duration = usePlayer((s) => s.duration);
  const [width, setWidth] = useState(1);
  const progress = duration > 0 ? position / duration : 0;
  const onPress = (e: GestureResponderEvent) => duration > 0 && seekTo((e.nativeEvent.locationX / width) * duration);
  return (
    <View style={{ marginTop: spacing.xl }}>
      <Pressable
        accessibilityRole="adjustable"
        accessibilityLabel={t.player.seek}
        accessibilityValue={{ min: 0, max: Math.round(duration), now: Math.round(position), text: formatClock(position) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => seekBy(e.nativeEvent.actionName === 'increment' ? 30 : -15)}
        onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
        onPress={onPress}
        style={styles.scrubberHit}
      >
        <View style={styles.scrubberTrack}>
          <View style={[styles.scrubberFill, { width: `${progress * 100}%` }]} />
        </View>
        <View style={[styles.scrubberThumb, { left: `${progress * 100}%` }]} />
      </Pressable>
      <View style={styles.timeRow}>
        <Text style={styles.time}>{formatClock(position)}</Text>
        <Text style={styles.time}>-{formatClock(Math.max(0, duration - position))}</Text>
      </View>
    </View>
  );
}

function EpisodePlayer({ item }: { item: EpisodeItem }) {
  const { t } = useT();
  const signedIn = useIsSignedIn();
  const episode = useEpisode(item.episodeId);
  const toggleLike = useToggleLike();
  const rate = usePlayer((s) => s.rate);
  const position = usePlayer((s) => s.position);
  const tracks = episode.data?.tracks ?? [];
  const activeIndex = tracks.reduce((acc, track, i) => (track.offsetSeconds !== null && track.offsetSeconds <= position ? i : acc), -1);
  const liked = episode.data?.isLiked ?? false;

  return (
    <>
      <View style={[styles.artworkWrap, { paddingHorizontal: spacing.xxl * 1.2 }]}>
        <Artwork uri={item.imageUrl} seed={item.episodeId} radius={radius.xl} />
      </View>
      <View style={styles.titleRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title} numberOfLines={2}>
            {item.title}
          </Text>
          <Pressable onPress={() => router.push(`/show/${item.showSlug}`)} accessibilityRole="link">
            <AppText variant="caption" numberOfLines={1} style={{ fontSize: 15 }}>
              {[item.showTitle, episode.data?.hosts.join(', ')].filter(Boolean).join(' · ')}
            </AppText>
          </Pressable>
        </View>
        <IconButton
          icon={Heart}
          label={liked ? t.player.unlike : t.player.like}
          size={28}
          weight={liked ? 'fill' : 'regular'}
          color={liked ? colors.accentText : colors.text}
          onPress={() => (signedIn ? toggleLike.mutate({ episodeId: item.episodeId, like: !liked }) : router.push('/sign-in'))}
        />
      </View>

      <Scrubber />

      <View style={styles.controls}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t.player.speed} ${rate}×`}
          onPress={() => setRate(SPEEDS[(SPEEDS.indexOf(rate) + 1) % SPEEDS.length])}
          style={styles.speedPill}
        >
          <Text style={styles.speedText}>{rate}×</Text>
        </Pressable>
        <IconButton icon={ArrowCounterClockwise} label={t.player.skipBack} size={30} onPress={() => seekBy(-15)} />
        <BigPlayButton />
        <IconButton icon={ArrowClockwise} label={t.player.skipForward} size={30} onPress={() => seekBy(30)} />
        <SleepButton />
      </View>

      {tracks.length ? (
        <View style={styles.trackCard}>
          {tracks.slice(Math.max(0, activeIndex - 1), Math.max(0, activeIndex - 1) + 4).map((track, i, list) => {
            const index = tracks.indexOf(track);
            const active = index === activeIndex;
            const past = index < activeIndex;
            return (
              <Pressable
                key={track.id}
                accessibilityRole="button"
                onPress={() => track.offsetSeconds !== null && seekTo(track.offsetSeconds)}
                style={[styles.trackItem, i < list.length - 1 && styles.trackDivider]}
              >
                <Text style={styles.trackTime}>{track.offsetSeconds !== null ? formatClock(track.offsetSeconds) : '--:--'}</Text>
                <Text style={[styles.trackTitle, active && { color: colors.accentText }]} numberOfLines={1}>
                  {track.artist ? `${track.title} · ${track.artist}` : track.title}
                </Text>
                {past ? <Check size={18} color={colors.textMuted} /> : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <View style={styles.bottomActions}>
        {episode.data?.allowDownload ? <DownloadButton episode={{ id: item.episodeId, title: item.title, imageUrl: item.imageUrl, durationSeconds: item.durationSeconds, show: episode.data.show }} /> : <View style={{ width: 42 }} />}
        <IconButton icon={Queue} label={t.player.queue} onPress={() => router.push('/queue')} />
        <IconButton icon={MusicNote} label={t.player.tracklist} onPress={() => router.push(`/tracklist/${item.episodeId}`)} />
        <IconButton
          icon={ShareNetwork}
          label={t.common.share}
          onPress={() => void Share.share({ message: `${item.title} — ${item.showTitle} · Nostos 100.6${episode.data?.externalUrl ? `\n${episode.data.externalUrl}` : ''}` })}
        />
      </View>
    </>
  );
}

export default function Player() {
  const { t } = useT();
  const current = usePlayer((s) => s.current);

  useEffect(() => {
    if (!current) router.back();
  }, [current]);

  if (!current) return <Screen />;

  return (
    <Screen edges={['top', 'bottom']}>
      <Header
        modal
        eyebrow={current.kind === 'live' ? t.player.playingLive : current.showTitle}
        title={current.kind === 'live' ? 'Nostos 100.6' : current.title}
        right={
          <IconButton
            icon={DotsThree}
            label={t.common.more}
            size={28}
            weight="bold"
            onPress={() => (current.kind === 'live' ? router.push('/queue') : router.push(`/episode/${current.episodeId}`))}
          />
        }
      />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {current.kind === 'live' ? <LivePlayer item={current} /> : <EpisodePlayer item={current} />}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.xl, paddingBottom: spacing.xxl },
  artworkWrap: { paddingHorizontal: spacing.xl, marginTop: spacing.md },
  artworkBadge: { position: 'absolute', top: spacing.lg, left: spacing.xl + spacing.lg },
  titleRow: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.xl, gap: spacing.md },
  title: { color: colors.text, fontFamily: fonts.bold, fontSize: 26 },
  nowNext: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg },
  nowNextCard: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.md },
  nowNextLabel: { color: colors.textMuted, fontFamily: fonts.medium, fontSize: 12, letterSpacing: 0.6 },
  nowNextTitle: { color: colors.text, fontFamily: fonts.bold, fontSize: 16, marginTop: 4 },
  trackRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  trackText: { flex: 1, color: colors.textMuted, fontFamily: fonts.mono, fontSize: 14 },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.xl },
  sideControl: { width: 48, alignItems: 'center', justifyContent: 'center' },
  timerLabel: { color: colors.accentText, fontFamily: fonts.mono, fontSize: 10, marginTop: 2 },
  bigPlay: { width: 92, height: 92, borderRadius: 46, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  pills: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.md, marginTop: spacing.xl, flexWrap: 'wrap' },
  scrubberHit: { height: 28, justifyContent: 'center' },
  scrubberTrack: { height: 6, borderRadius: 3, backgroundColor: colors.surfaceRaised, overflow: 'hidden' },
  scrubberFill: { height: 6, backgroundColor: colors.accent },
  scrubberThumb: { position: 'absolute', width: 16, height: 16, borderRadius: 8, marginLeft: -8, backgroundColor: colors.text },
  timeRow: { flexDirection: 'row', justifyContent: 'space-between' },
  time: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 13 },
  speedPill: { minWidth: 72, height: 40, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  speedText: { color: colors.text, fontFamily: fonts.medium, fontSize: 15 },
  trackCard: { backgroundColor: colors.surface, borderRadius: radius.lg, paddingHorizontal: spacing.lg, marginTop: spacing.xl },
  trackItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, minHeight: 48 },
  trackDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider },
  trackTime: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 14, width: 64 },
  trackTitle: { flex: 1, color: colors.text, fontFamily: fonts.medium, fontSize: 16 },
  bottomActions: { flexDirection: 'row', justifyContent: 'space-around', marginTop: spacing.xl },
});
