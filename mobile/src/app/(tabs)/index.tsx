import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useDiscover, useInbox, useLive, useMe, useProgress, useSchedule } from '@/api/hooks';
import type { ScheduleItem } from '@/api/types';
import { playEpisode, playLive, togglePlayback } from '@/audio/engine';
import { usePlayer } from '@/audio/store';
import { Artwork } from '@/components/Artwork';
import { Bell, MagnifyingGlass } from '@/components/icons';
import { EpisodeRow, PlayCircle } from '@/components/rows';
import { Screen, useContentInset } from '@/components/Screen';
import { OfflineBanner } from '@/components/states';
import { AppText, IconButton, LiveBadge, ProgressBar, SectionHeader } from '@/components/ui';
import { Waveform } from '@/components/Waveform';
import { fmt, useT } from '@/i18n';
import { formatClock, formatCount, formatTime, formatTimeRange, stationDateKey, stationHour } from '@/lib/format';
import { useNow } from '@/lib/useNow';
import { useCurrentUser } from '@/stores/auth';
import { useSettings } from '@/stores/settings';
import { colors, fonts, radius, spacing } from '@/theme';

function greetingFor(hour: number, t: ReturnType<typeof useT>['t']) {
  if (hour < 12) return t.home.goodMorning;
  if (hour < 18) return t.home.goodAfternoon;
  return t.home.goodEvening;
}

function UpNextCard({ item }: { item: ScheduleItem }) {
  const { locale, t } = useT();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.title}, ${formatTime(item.startsAt, locale)}`}
      onPress={() => (item.showSlug ? router.push(`/show/${item.showSlug}`) : router.push('/(tabs)/schedule'))}
      style={({ pressed }) => [styles.upNext, pressed && { opacity: 0.85 }]}
    >
      <Artwork uri={item.imageUrl} seed={item.showSlug ?? item.title} size={176} radius={radius.lg} />
      <Text style={styles.upNextTitle} numberOfLines={1}>
        {item.title}
      </Text>
      <Text style={styles.meta} numberOfLines={1}>
        {[formatTime(item.startsAt, locale), item.isReplay ? t.common.replay : item.genres[0]].filter(Boolean).join(' · ')}
      </Text>
    </Pressable>
  );
}

export default function Home() {
  const { t, locale } = useT();
  const user = useCurrentUser();
  const me = useMe();
  const live = useLive();
  const today = stationDateKey();
  const schedule = useSchedule(today, 2);
  const discover = useDiscover();
  const progress = useProgress(true);
  const inbox = useInbox();
  const localRecent = useSettings((s) => s.recent);
  const current = usePlayer((s) => s.current);
  const status = usePlayer((s) => s.status);
  const bottom = useContentInset(true);

  const isLivePlaying = current?.kind === 'live' && (status === 'playing' || status === 'loading');
  const show = live.data?.show;
  const nowPlaying = live.data?.nowPlaying;
  const unread = inbox.data?.some((n) => !n.isRead) ?? false;

  const now = useNow(60_000);
  const upNext = useMemo(
    () =>
      (schedule.data ?? [])
        .flatMap((d) => d.items)
        .filter((i) => Date.parse(i.startsAt) > now && !i.isFallback)
        .slice(0, 8),
    [schedule.data, now],
  );

  const recent = useMemo(() => {
    if (progress.data?.length) {
      return progress.data.slice(0, 5).map((p) => ({
        key: p.episode.id,
        title: p.episode.title,
        subtitle: p.episode.show.title,
        imageUrl: p.episode.imageUrl,
        position: p.positionSeconds,
        duration: p.durationSeconds ?? p.episode.durationSeconds ?? 0,
        play: () => void playEpisode(p.episode, { startAt: p.positionSeconds }),
      }));
    }
    return localRecent
      .filter((r) => !r.durationSeconds || r.positionSeconds < r.durationSeconds - 30)
      .slice(0, 5)
      .map((r) => ({
        key: r.episodeId,
        title: r.title,
        subtitle: r.showTitle,
        imageUrl: r.imageUrl,
        position: r.positionSeconds,
        duration: r.durationSeconds ?? 0,
        play: () =>
          void playEpisode(
            { id: r.episodeId, title: r.title, imageUrl: r.imageUrl, durationSeconds: r.durationSeconds, show: { id: '', slug: '', title: r.showTitle, imageUrl: r.imageUrl } },
            { startAt: r.positionSeconds },
          ),
      }));
  }, [progress.data, localRecent]);

  const name = me.data?.displayName ?? user?.displayName ?? t.home.guest;
  const onRefresh = () => {
    void live.refetch();
    void schedule.refetch();
    void discover.refetch();
    void progress.refetch();
  };

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={{ paddingBottom: bottom }}
        refreshControl={<RefreshControl refreshing={live.isRefetching} onRefresh={onRefresh} tintColor={colors.accent} />}
      >
        <View style={styles.header}>
          <Image source={require('../../../assets/logo.png')} style={styles.logo} contentFit="contain" accessibilityLabel="Nostos 100.6" />
          <View style={{ flex: 1 }}>
            <AppText variant="caption" style={{ fontSize: 15 }}>
              {greetingFor(stationHour(), t)}
            </AppText>
            <Text style={styles.name} numberOfLines={1}>
              {name}
            </Text>
          </View>
          <IconButton icon={MagnifyingGlass} label={t.search.placeholder} variant="surface" onPress={() => router.push('/search')} />
          <View>
            <IconButton icon={Bell} label={t.alerts.title} variant="surface" onPress={() => router.push('/notifications')} />
            {unread ? <View style={styles.badge} /> : null}
          </View>
        </View>

        <OfflineBanner />

        <View style={styles.hero}>
          {show?.imageUrl ? <Image source={{ uri: show.imageUrl }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
          <LinearGradient
            colors={show?.imageUrl ? ['rgba(237,34,39,0.55)', 'rgba(30,8,10,0.92)'] : ['#FF4B50', '#B3161B', '#3A1012']}
            start={{ x: 0.2, y: 0 }}
            end={{ x: 0.8, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t.common.liveNow}: ${show?.title ?? 'Nostos 100.6'}`}
            onPress={() => router.push('/player')}
            style={{ flex: 1, gap: spacing.sm }}
          >
            <LiveBadge label={t.common.liveNow} subtle />
            <View style={{ flex: 1, justifyContent: 'center', gap: spacing.xs }}>
              <Text style={styles.heroTitle} numberOfLines={2}>
                {show?.title ?? 'Nostos 100.6'}
              </Text>
              <Text style={styles.heroMeta} numberOfLines={2}>
                {[
                  show?.hosts.length ? fmt(t.common.with, { hosts: show.hosts.join(', ') }) : null,
                  show ? formatTimeRange(show.startsAt, show.endsAt, locale) : null,
                  live.data?.listeners ? fmt(t.common.listening, { n: formatCount(live.data.listeners, locale) }) : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
            {nowPlaying ? (
              <View style={styles.nowPlaying}>
                <Waveform playing={isLivePlaying} bars={14} progress={1} height={18} style={{ width: 60 }} />
                <Text style={styles.heroMeta} numberOfLines={1}>
                  {nowPlaying.artist ? `${nowPlaying.artist} — ${nowPlaying.title}` : nowPlaying.title}
                </Text>
              </View>
            ) : null}
          </Pressable>
          <View style={styles.heroFooter}>
            <Text style={[styles.heroMeta, { flex: 1 }]}>
              {live.data && !live.data.streamOnline ? t.home.streamOffline : 'Nostos 100.6 · 100.6 FM'}
            </Text>
            <PlayCircle
              size={68}
              playing={isLivePlaying}
              label={isLivePlaying ? t.common.pause : t.common.play}
              onPress={() => (current?.kind === 'live' ? togglePlayback() : void playLive(live.data ?? null))}
            />
          </View>
        </View>

        {upNext.length ? (
          <View style={styles.section}>
            <SectionHeader title={t.home.upNext} action={t.common.seeAll} onAction={() => router.push('/(tabs)/schedule')} style={styles.inset} />
            <FlatList
              horizontal
              data={upNext}
              keyExtractor={(i) => `${i.showSlug}-${i.startsAt}`}
              renderItem={({ item }) => <UpNextCard item={item} />}
              contentContainerStyle={{ paddingHorizontal: spacing.xl, gap: spacing.lg }}
              showsHorizontalScrollIndicator={false}
            />
          </View>
        ) : null}

        {recent.length ? (
          <View style={[styles.section, styles.inset]}>
            <SectionHeader title={t.home.recentlyPlayed} action={!progress.data?.length ? t.common.clear : undefined} onAction={() => useSettings.getState().clearRecent()} />
            {recent.map((r) => (
              <Pressable key={r.key} accessibilityRole="button" onPress={r.play} style={styles.recentRow}>
                <Artwork uri={r.imageUrl} seed={r.key} size={64} />
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.recentTitle} numberOfLines={1}>
                    {r.title}
                  </Text>
                  <Text style={styles.meta} numberOfLines={1}>
                    {r.duration > 0 ? `${r.subtitle} · ${fmt(t.home.left, { time: formatClock(r.duration - r.position) })}` : r.subtitle}
                  </Text>
                  {r.duration > 0 ? <ProgressBar value={r.position / r.duration} /> : null}
                </View>
              </Pressable>
            ))}
          </View>
        ) : null}

        {discover.data?.latest.length ? (
          <View style={[styles.section, styles.inset]}>
            <SectionHeader title={t.home.latestEpisodes} action={t.common.seeAll} onAction={() => router.push('/(tabs)/discover')} />
            {discover.data.latest.slice(0, 5).map((e) => (
              <EpisodeRow key={e.id} episode={e} showShowTitle />
            ))}
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.xl, paddingVertical: spacing.lg },
  logo: { width: 52, height: 52 },
  name: { color: colors.text, fontFamily: fonts.bold, fontSize: 22 },
  badge: { position: 'absolute', top: 8, right: 10, width: 9, height: 9, borderRadius: 5, backgroundColor: colors.accent, borderWidth: 1.5, borderColor: colors.surface },
  hero: {
    marginHorizontal: spacing.xl,
    borderRadius: radius.xl,
    overflow: 'hidden',
    padding: spacing.xl,
    minHeight: 260,
    gap: spacing.md,
    backgroundColor: colors.accentDeep,
  },
  heroTitle: { color: colors.text, fontFamily: fonts.bold, fontSize: 30 },
  heroMeta: { color: 'rgba(255,255,255,0.88)', fontFamily: fonts.regular, fontSize: 15 },
  heroFooter: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  nowPlaying: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  section: { marginTop: spacing.xxl },
  inset: { paddingHorizontal: spacing.xl },
  upNext: { width: 176 },
  upNextTitle: { color: colors.text, fontFamily: fonts.bold, fontSize: 17, marginTop: spacing.sm },
  meta: { color: colors.textMuted, fontFamily: fonts.regular, fontSize: 14 },
  recentRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  recentTitle: { color: colors.text, fontFamily: fonts.bold, fontSize: 17 },
});
