import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import {
  useClearHistory,
  useCreatePlaylist,
  useFollows,
  useLikes,
  usePlaylists,
  useProgress,
  useRemoveSavedTrack,
  useSavedTracks,
} from '@/api/hooks';
import { playEpisode } from '@/audio/engine';
import { Artwork } from '@/components/Artwork';
import { BookmarkSimple, ClockCounterClockwise, DownloadSimple, Heart, Plus, Trash } from '@/components/icons';
import { EpisodeRow, PlayCircle, ShowTile } from '@/components/rows';
import { PageTitle, Screen, useContentInset } from '@/components/Screen';
import { EmptyState, OfflineBanner, SignInPrompt } from '@/components/states';
import { TextPrompt } from '@/components/TextPrompt';
import { AppText, Button, IconButton, Loading, ProgressBar, SectionHeader, Segmented } from '@/components/ui';
import { fmt, useT } from '@/i18n';
import { formatBytes, formatClock, formatDuration } from '@/lib/format';
import { useIsSignedIn } from '@/stores/auth';
import { useDownloads } from '@/stores/downloads';
import { useSettings } from '@/stores/settings';
import { colors, fonts, radius, spacing } from '@/theme';

type Tab = 'shows' | 'liked' | 'downloads' | 'history';

function ShowsTab({ onCreatePlaylist }: { onCreatePlaylist: () => void }) {
  const { t } = useT();
  const { width } = useWindowDimensions();
  const follows = useFollows();
  const playlists = usePlaylists();
  const progress = useProgress(true);
  const savedTracks = useSavedTracks();
  const removeTrack = useRemoveSavedTrack();
  const resume = progress.data?.[0];
  const tile = (width - spacing.xl * 2 - spacing.md * 2) / 3;

  if (follows.isLoading) return <Loading />;
  const empty = !follows.data?.length && !playlists.data?.length && !resume && !savedTracks.data?.length;
  if (empty) {
    return <EmptyState icon={BookmarkSimple} title={t.library.emptyTitle} body={t.library.emptyBody} action={t.library.explore} onAction={() => router.push('/(tabs)/discover')} />;
  }

  return (
    <>
      {resume ? (
        <View style={styles.section}>
          <SectionHeader title={t.home.continueListening} />
          <Pressable style={styles.resume} onPress={() => router.push(`/episode/${resume.episode.id}`)} accessibilityRole="button">
            <Artwork uri={resume.episode.imageUrl} seed={resume.episode.id} size={68} />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.title} numberOfLines={1}>
                {resume.episode.title}
              </Text>
              <AppText variant="caption">
                {fmt(t.home.left, { time: formatClock((resume.durationSeconds ?? resume.episode.durationSeconds ?? 0) - resume.positionSeconds) })}
              </AppText>
              <ProgressBar value={resume.positionSeconds / (resume.durationSeconds || resume.episode.durationSeconds || 1)} />
            </View>
            <PlayCircle label={t.common.play} onPress={() => void playEpisode(resume.episode, { startAt: resume.positionSeconds })} />
          </Pressable>
        </View>
      ) : null}

      <View style={styles.section}>
        <SectionHeader title={t.library.playlists} />
        {(playlists.data ?? []).map((p) => (
          <Pressable key={p.id} style={styles.listRow} onPress={() => router.push(`/playlist/${p.id}`)} accessibilityRole="button">
            <Artwork uri={p.imageUrl} seed={p.id} size={58} />
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{p.name}</Text>
              <AppText variant="caption">{fmt(t.library.items, { n: p.count })}</AppText>
            </View>
          </Pressable>
        ))}
        <Pressable style={styles.listRow} onPress={onCreatePlaylist} accessibilityRole="button">
          <View style={styles.newPlaylist}>
            <Plus size={24} color={colors.textMuted} />
          </View>
          <Text style={styles.title}>{t.library.newPlaylist}</Text>
        </Pressable>
      </View>

      {follows.data?.length ? (
        <View style={styles.section}>
          <SectionHeader title={t.library.savedShows} />
          <View style={styles.grid}>
            {follows.data.map((show) => (
              <ShowTile key={show.id} show={show} width={tile} />
            ))}
          </View>
        </View>
      ) : null}

      {savedTracks.data?.length ? (
        <View style={styles.section}>
          <SectionHeader title={t.library.savedTracks} />
          {savedTracks.data.map((track) => (
            <View key={track.id} style={styles.listRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.title} numberOfLines={1}>
                  {track.title}
                </Text>
                <AppText variant="caption" numberOfLines={1}>
                  {track.artist}
                </AppText>
              </View>
              <IconButton icon={Trash} label={t.common.remove} color={colors.textMuted} onPress={() => removeTrack.mutate(track.id)} />
            </View>
          ))}
        </View>
      ) : null}
    </>
  );
}

function LikedTab() {
  const { t } = useT();
  const likes = useLikes();
  if (likes.isLoading) return <Loading />;
  if (!likes.data?.length) return <EmptyState icon={Heart} title={t.library.emptyTitle} body={t.library.emptyLiked} />;
  return (
    <View style={styles.section}>
      {likes.data.map((e) => (
        <EpisodeRow key={e.id} episode={e} showShowTitle />
      ))}
    </View>
  );
}

function DownloadsTab() {
  const { t } = useT();
  const items = useDownloads((s) => s.items);
  const done = Object.values(items)
    .filter((d) => d.status === 'done')
    .sort((a, b) => b.createdAt - a.createdAt);
  const active = Object.values(items).filter((d) => d.status !== 'done').length;
  if (!done.length && !active) return <EmptyState icon={DownloadSimple} title={t.library.emptyTitle} body={t.downloads.empty} action={t.library.explore} onAction={() => router.push('/(tabs)/discover')} />;
  return (
    <View style={styles.section}>
      <SectionHeader title={t.downloads.downloaded} action={t.common.edit} onAction={() => router.push('/downloads')} />
      {done.map((d) => (
        <Pressable
          key={d.episodeId}
          style={styles.listRow}
          accessibilityRole="button"
          onPress={() =>
            void playEpisode({ id: d.episodeId, title: d.title, imageUrl: d.imageUrl, durationSeconds: d.durationSeconds, show: { id: '', slug: d.showSlug, title: d.showTitle, imageUrl: d.imageUrl } })
          }
        >
          <Artwork uri={d.imageUrl} seed={d.episodeId} size={58} />
          <View style={{ flex: 1 }}>
            <Text style={styles.title} numberOfLines={1}>
              {d.title}
            </Text>
            <AppText variant="caption">{[d.showTitle, formatDuration(d.durationSeconds), d.sizeBytes ? formatBytes(d.sizeBytes) : null].filter(Boolean).join(' · ')}</AppText>
          </View>
        </Pressable>
      ))}
      {active ? <Button label={`${t.downloads.title} (${active})`} variant="outline" onPress={() => router.push('/downloads')} style={{ marginTop: spacing.lg }} /> : null}
    </View>
  );
}

function HistoryTab() {
  const { t } = useT();
  const signedIn = useIsSignedIn();
  const history = useProgress(false);
  const clear = useClearHistory();
  const local = useSettings((s) => s.recent);
  const clearLocal = useSettings((s) => s.clearRecent);

  const confirmClear = () =>
    Alert.alert(t.library.clearHistory, undefined, [
      { text: t.common.cancel, style: 'cancel' },
      {
        text: t.common.clear,
        style: 'destructive',
        onPress: () => {
          clearLocal();
          if (signedIn) clear.mutate();
        },
      },
    ]);

  if (signedIn && history.isLoading) return <Loading />;
  const items = signedIn
    ? (history.data ?? []).map((p) => ({ episode: p.episode, position: p.positionSeconds, duration: p.durationSeconds ?? p.episode.durationSeconds }))
    : local.map((r) => ({
        episode: { id: r.episodeId, slug: '', title: r.title, imageUrl: r.imageUrl, publishedAt: new Date(r.playedAt).toISOString(), durationSeconds: r.durationSeconds, kind: 'episode' as const, show: { id: '', slug: '', title: r.showTitle, imageUrl: r.imageUrl }, genres: [], hasAudio: true },
        position: r.positionSeconds,
        duration: r.durationSeconds,
      }));
  if (!items.length) return <EmptyState icon={ClockCounterClockwise} title={t.library.emptyTitle} body={t.library.emptyHistory} />;
  return (
    <View style={styles.section}>
      <SectionHeader title={t.library.history} action={t.library.clearHistory} onAction={confirmClear} />
      {items.map(({ episode, position, duration }) => (
        <View key={episode.id}>
          <EpisodeRow episode={episode} showShowTitle />
          {duration ? <ProgressBar value={position / duration} height={3} style={{ marginTop: -spacing.sm, marginBottom: spacing.sm, marginLeft: 76 }} /> : null}
        </View>
      ))}
    </View>
  );
}

export default function Library() {
  const { t } = useT();
  const signedIn = useIsSignedIn();
  const [tab, setTab] = useState<Tab>('shows');
  const [prompt, setPrompt] = useState(false);
  const createPlaylist = useCreatePlaylist();
  const follows = useFollows();
  const bottom = useContentInset(true);

  const requireAuth = tab === 'shows' || tab === 'liked';

  return (
    <Screen>
      <PageTitle
        title={t.library.title}
        right={<IconButton icon={Plus} label={t.library.newPlaylist} variant="surface" onPress={() => (signedIn ? setPrompt(true) : router.push('/sign-in'))} />}
      />
      <Segmented
        style={{ marginHorizontal: spacing.xl }}
        value={tab}
        onChange={setTab}
        options={[
          { value: 'shows', label: t.library.shows },
          { value: 'liked', label: t.library.liked },
          { value: 'downloads', label: t.library.downloads },
          { value: 'history', label: t.library.history },
        ]}
      />
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingBottom: bottom, paddingTop: spacing.md }}
        refreshControl={signedIn ? <RefreshControl refreshing={follows.isRefetching} onRefresh={() => void follows.refetch()} tintColor={colors.accent} /> : undefined}
      >
        <View style={{ marginHorizontal: -spacing.xl }}>
          <OfflineBanner />
        </View>
        {requireAuth && !signedIn ? (
          <SignInPrompt icon={tab === 'liked' ? Heart : BookmarkSimple} body={t.library.emptyBody} />
        ) : tab === 'shows' ? (
          <ShowsTab onCreatePlaylist={() => setPrompt(true)} />
        ) : tab === 'liked' ? (
          <LikedTab />
        ) : tab === 'downloads' ? (
          <DownloadsTab />
        ) : (
          <HistoryTab />
        )}
      </ScrollView>
      <TextPrompt
        visible={prompt}
        title={t.library.newPlaylist}
        placeholder={t.library.playlistName}
        onClose={() => setPrompt(false)}
        onSubmit={(name) => {
          setPrompt(false);
          createPlaylist.mutate(name);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: spacing.lg },
  title: { color: colors.text, fontFamily: fonts.bold, fontSize: 16 },
  resume: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  newPlaylist: {
    width: 58,
    height: 58,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.textFaint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
});
