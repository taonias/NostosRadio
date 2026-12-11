import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useAppConfig, useEpisode, useToggleLike } from '@/api/hooks';
import { playEpisode, seekTo, togglePlayback } from '@/audio/engine';
import { toQueueItem, usePlayer } from '@/audio/store';
import { Artwork } from '@/components/Artwork';
import { ArrowSquareOut, Heart, Pause, Play, Plus, Queue, ShareNetwork } from '@/components/icons';
import { DownloadButton } from '@/components/rows';
import { Header, Screen, useContentInset } from '@/components/Screen';
import { ErrorState } from '@/components/states';
import { AppText, Button, IconButton, Loading, ProgressBar, Tag } from '@/components/ui';
import { fmt, tagName, useT } from '@/i18n';
import { formatClock, formatCount, formatDate, formatDuration } from '@/lib/format';
import { openUrl, share } from '@/lib/navigation';
import { useIsSignedIn } from '@/stores/auth';
import { toast } from '@/stores/toast';
import { colors, fonts, radius, spacing, type } from '@/theme';

export default function EpisodeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, lang, locale } = useT();
  const signedIn = useIsSignedIn();
  const episode = useEpisode(id);
  const appConfig = useAppConfig();
  const like = useToggleLike();
  const enqueue = usePlayer((s) => s.enqueue);
  const isCurrent = usePlayer((s) => s.current?.kind === 'episode' && s.current.episodeId === id);
  const isPlaying = usePlayer((s) => s.status === 'playing' || s.status === 'loading');
  const bottom = useContentInset();
  const data = episode.data;

  if (episode.isLoading) {
    return (
      <Screen>
        <Header />
        <Loading />
      </Screen>
    );
  }
  if (episode.isError || !data) {
    return (
      <Screen>
        <Header />
        <ErrorState onRetry={() => void episode.refetch()} />
      </Screen>
    );
  }

  const progress = data.progressSeconds && data.durationSeconds ? data.progressSeconds / data.durationSeconds : 0;
  const summary = { id: data.id, title: data.title, imageUrl: data.imageUrl, durationSeconds: data.durationSeconds, show: data.show, publishedAt: data.publishedAt };
  const play = () => (isCurrent ? togglePlayback() : void playEpisode(summary, { startAt: data.progressSeconds }));
  const canDownload = data.hasAudio && data.allowDownload && appConfig.data?.features.downloads !== false;

  return (
    <Screen>
      <Header
        eyebrow={data.show.title}
        right={<IconButton icon={ShareNetwork} label={t.common.share} onPress={() => share(data.title, data.externalUrl ?? appConfig.data?.station.websiteUrl)} />}
      />
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingBottom: bottom }}>
        <Artwork uri={data.imageUrl ?? data.show.imageUrl} seed={data.id} radius={radius.xl} />
        <Pressable onPress={() => router.push(`/show/${data.show.slug}`)} accessibilityRole="link">
          <Text style={styles.showTitle}>{data.show.title.toUpperCase()}</Text>
        </Pressable>
        <Text style={[type.title, { marginTop: 4 }]} accessibilityRole="header">
          {data.title}
        </Text>
        <AppText variant="caption" style={{ fontSize: 15, marginTop: spacing.xs }}>
          {[formatDate(data.publishedAt, locale), formatDuration(data.durationSeconds), data.playCount ? fmt(t.episode.playCount, { n: formatCount(data.playCount, locale) }) : null]
            .filter(Boolean)
            .join(' · ')}
        </AppText>
        {data.hosts.length ? <AppText variant="caption" style={{ marginTop: 2 }}>{fmt(t.common.with, { hosts: data.hosts.join(', ') })}</AppText> : null}

        {progress > 0 && progress < 1 ? (
          <View style={{ marginTop: spacing.lg, gap: 4 }}>
            <ProgressBar value={progress} />
            <AppText variant="caption">{fmt(t.home.left, { time: formatClock((data.durationSeconds ?? 0) - (data.progressSeconds ?? 0)) })}</AppText>
          </View>
        ) : null}

        <View style={styles.actions}>
          {data.hasAudio ? (
            <Button label={isCurrent && isPlaying ? t.common.pause : t.common.play} icon={isCurrent && isPlaying ? Pause : Play} onPress={play} style={{ flex: 1 }} />
          ) : (
            <AppText variant="caption" style={{ flex: 1 }}>
              {t.player.unavailable}
            </AppText>
          )}
          <IconButton
            icon={Heart}
            label={data.isLiked ? t.player.unlike : t.player.like}
            weight={data.isLiked ? 'fill' : 'regular'}
            color={data.isLiked ? colors.accentText : colors.text}
            variant="surface"
            onPress={() => (signedIn ? like.mutate({ episodeId: data.id, like: !data.isLiked }) : router.push('/sign-in'))}
          />
          {canDownload ? <DownloadButton episode={summary} /> : null}
        </View>
        <View style={styles.secondary}>
          {data.hasAudio ? (
            <Button
              label={t.queue.addToQueue}
              icon={Queue}
              variant="outline"
              compact
              style={{ flex: 1 }}
              onPress={() => {
                enqueue(toQueueItem(summary));
                toast(t.queue.added);
              }}
            />
          ) : null}
          {appConfig.data?.features.playlists !== false ? (
            <Button
              label={t.library.addToPlaylist}
              icon={Plus}
              variant="outline"
              compact
              style={{ flex: 1 }}
              onPress={() => (signedIn ? router.push({ pathname: '/add-to-playlist', params: { episodeId: data.id } }) : router.push('/sign-in'))}
            />
          ) : null}
        </View>

        {data.description ? <AppText style={{ color: colors.textMuted, lineHeight: 24, marginTop: spacing.xl }}>{data.description}</AppText> : null}
        {data.tags.length ? (
          <View style={styles.tags}>
            {data.tags.map((tag) => (
              <Pressable key={tag.slug} onPress={() => router.push(`/genre/${tag.slug}`)} accessibilityRole="link">
                <Tag label={tagName(tag, lang)} />
              </Pressable>
            ))}
          </View>
        ) : null}

        {data.tracks.length ? (
          <View style={{ marginTop: spacing.xl }}>
            <View style={styles.trackHeader}>
              <AppText variant="heading">{t.tracklist.title}</AppText>
              <AppText variant="caption">{fmt(t.episode.tracks, { n: data.tracks.length })}</AppText>
            </View>
            {data.tracks.slice(0, 8).map((track) => (
              <Pressable
                key={track.id}
                style={styles.track}
                disabled={!isCurrent || track.offsetSeconds === null}
                onPress={() => track.offsetSeconds !== null && seekTo(track.offsetSeconds)}
                accessibilityRole="button"
              >
                <Text style={styles.trackTime}>{track.offsetSeconds !== null ? formatClock(track.offsetSeconds) : String(track.position).padStart(2, '0')}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.trackTitle} numberOfLines={1}>
                    {track.title}
                  </Text>
                  <AppText variant="caption" numberOfLines={1}>
                    {track.artist}
                  </AppText>
                </View>
              </Pressable>
            ))}
            {data.tracks.length > 8 ? <Button label={t.common.seeAll} variant="outline" onPress={() => router.push(`/tracklist/${data.id}`)} style={{ marginTop: spacing.md }} /> : null}
          </View>
        ) : null}

        {data.externalUrl ? (
          <Button label={t.episode.listenOn} icon={ArrowSquareOut} variant="ghost" onPress={() => openUrl(data.externalUrl)} style={{ marginTop: spacing.lg }} />
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  showTitle: { color: colors.accentText, fontFamily: fonts.bold, fontSize: 13, letterSpacing: 1.2, marginTop: spacing.xl },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.xl },
  secondary: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.md },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.lg },
  trackHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: spacing.sm },
  track: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  trackTime: { color: colors.textFaint, fontFamily: fonts.mono, fontSize: 13, width: 56 },
  trackTitle: { color: colors.text, fontFamily: fonts.bold, fontSize: 15 },
});
