import { router, useLocalSearchParams } from 'expo-router';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { useEpisode, useLive, useLiveTracks, useSaveTrack, useSavedTracks } from '@/api/hooks';
import { seekTo } from '@/audio/engine';
import { usePlayer } from '@/audio/store';
import { Artwork } from '@/components/Artwork';
import { BookmarkSimple, MagnifyingGlass, MusicNote } from '@/components/icons';
import { Header, Screen, useContentInset } from '@/components/Screen';
import { EmptyState, ErrorState } from '@/components/states';
import { AppText, Button, IconButton, LiveBadge, Loading } from '@/components/ui';
import { config } from '@/config';
import { useT } from '@/i18n';
import { formatClock, formatTime } from '@/lib/format';
import { openUrl } from '@/lib/navigation';
import { useIsSignedIn } from '@/stores/auth';
import { toast } from '@/stores/toast';
import { colors, fonts, radius, spacing } from '@/theme';

type Row = { key: string; artist: string; title: string; time: string | null; offset: number | null; isNow: boolean };

export default function Tracklist() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isLive = id === 'live';
  const { t, locale } = useT();
  const signedIn = useIsSignedIn();
  const live = useLive();
  const liveTracks = useLiveTracks();
  const episode = useEpisode(isLive ? undefined : id);
  const saved = useSavedTracks();
  const save = useSaveTrack();
  const position = usePlayer((s) => (s.current?.kind === 'episode' && s.current.episodeId === id ? s.position : null));
  const bottom = useContentInset();

  const query = isLive ? liveTracks : episode;
  const savedKeys = new Set((saved.data ?? []).map((s) => `${s.artist}|${s.title}`.toLowerCase()));

  let rows: Row[] = [];
  if (isLive) {
    rows = (liveTracks.data ?? []).map((track, i) => ({
      key: `${track.playedAt}-${i}`,
      artist: track.artist ?? '',
      title: track.title,
      time: formatTime(track.playedAt, locale),
      offset: null,
      isNow: i === 0 && Boolean(live.data?.nowPlaying),
    }));
  } else if (episode.data) {
    const tracks = episode.data.tracks;
    const activeIndex = position === null ? -1 : tracks.reduce((acc, tr, i) => (tr.offsetSeconds !== null && tr.offsetSeconds <= position ? i : acc), -1);
    rows = tracks.map((track, i) => ({
      key: track.id,
      artist: track.artist,
      title: track.title,
      time: track.offsetSeconds !== null ? formatClock(track.offsetSeconds) : String(track.position).padStart(2, '0'),
      offset: track.offsetSeconds,
      isNow: i === activeIndex,
    }));
  }

  const saveTrack = (row: Row) => {
    if (!signedIn) return router.push('/sign-in');
    save.mutate({ artist: row.artist, title: row.title, episodeId: isLive ? null : id }, { onSuccess: () => toast(t.tracklist.saved) });
  };
  const saveAll = async () => {
    if (!signedIn) return router.push('/sign-in');
    for (const row of rows.filter((r) => !savedKeys.has(`${r.artist}|${r.title}`.toLowerCase()))) {
      await save.mutateAsync({ artist: row.artist, title: row.title, episodeId: isLive ? null : id });
    }
    toast(t.tracklist.saved);
  };

  const title = isLive ? (live.data?.show?.title ?? t.tracklist.liveTitle) : (episode.data?.title ?? '');
  const imageUrl = isLive ? live.data?.show?.imageUrl : (episode.data?.imageUrl ?? episode.data?.show.imageUrl);

  return (
    <Screen>
      <Header title={t.tracklist.title} />
      {query.isLoading ? (
        <Loading />
      ) : query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(r) => r.key}
          contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingBottom: bottom }}
          ListHeaderComponent={
            <View style={styles.header}>
              <Artwork uri={imageUrl} seed={id} size={72} />
              <View style={{ flex: 1, gap: 4 }}>
                {isLive ? <LiveBadge label={t.common.live} small /> : null}
                <Text style={styles.headerTitle} numberOfLines={2}>
                  {title}
                </Text>
                <AppText variant="caption">{isLive ? t.tracklist.liveTitle : episode.data?.show.title}</AppText>
              </View>
            </View>
          }
          ListEmptyComponent={<EmptyState icon={MusicNote} title={t.tracklist.title} body={t.tracklist.empty} />}
          renderItem={({ item }) => {
            const isSaved = savedKeys.has(`${item.artist}|${item.title}`.toLowerCase());
            return (
              <Pressable
                style={[styles.row, item.isNow && styles.rowNow]}
                disabled={item.offset === null || position === null}
                onPress={() => item.offset !== null && seekTo(item.offset)}
                accessibilityRole="button"
                accessibilityLabel={`${item.artist} — ${item.title}`}
              >
                <Text style={[styles.time, item.isNow && { color: colors.accentText }]}>{item.time}</Text>
                <View style={{ flex: 1 }}>
                  {item.isNow ? <Text style={styles.nowLabel}>{t.tracklist.nowPlaying.toUpperCase()}</Text> : null}
                  <Text style={styles.title} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <AppText variant="caption" numberOfLines={1}>
                    {item.artist}
                  </AppText>
                </View>
                <IconButton
                  icon={MagnifyingGlass}
                  label={t.tracklist.search}
                  size={20}
                  color={colors.textMuted}
                  onPress={() => openUrl(config.trackSearchUrl + encodeURIComponent(`${item.artist} ${item.title}`))}
                />
                <IconButton
                  icon={BookmarkSimple}
                  label={isSaved ? t.tracklist.saved : t.tracklist.saveAll}
                  size={20}
                  weight={isSaved ? 'fill' : 'regular'}
                  color={isSaved ? colors.accentText : colors.textMuted}
                  onPress={() => !isSaved && saveTrack(item)}
                />
              </Pressable>
            );
          }}
          ListFooterComponent={
            rows.length ? (
              <View style={{ marginTop: spacing.xl, gap: spacing.md }}>
                <Button label={t.tracklist.saveAll} icon={BookmarkSimple} variant="outline" loading={save.isPending} onPress={() => void saveAll()} />
                <AppText variant="caption" style={{ textAlign: 'center' }}>
                  {t.tracklist.footer}
                </AppText>
              </View>
            ) : undefined
          }
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.lg },
  headerTitle: { color: colors.text, fontFamily: fonts.bold, fontSize: 19 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.sm, borderRadius: radius.md },
  rowNow: { backgroundColor: colors.accentSoft },
  time: { color: colors.textFaint, fontFamily: fonts.mono, fontSize: 13, width: 56 },
  nowLabel: { color: colors.accentText, fontFamily: fonts.bold, fontSize: 11, letterSpacing: 1.2 },
  title: { color: colors.text, fontFamily: fonts.bold, fontSize: 16 },
});
