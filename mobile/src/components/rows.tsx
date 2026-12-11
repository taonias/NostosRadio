import { router } from 'expo-router';
import { memo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import type { EpisodeSummary, ShowSummary } from '@/api/types';
import { playEpisode, togglePlayback } from '@/audio/engine';
import { usePlayer } from '@/audio/store';
import { fmt, useT } from '@/i18n';
import { formatDuration, formatShortDate } from '@/lib/format';
import { DownloadBlockedError, useDownloads } from '@/stores/downloads';
import { toast } from '@/stores/toast';
import { colors, fonts, radius, spacing } from '@/theme';

import { Artwork } from './Artwork';
import { Check, DownloadSimple, Pause, Play, X } from './icons';
import { IconButton } from './ui';

export function PlayCircle({ playing, onPress, size = 48, label }: { playing?: boolean; onPress: () => void; size?: number; label: string }) {
  return (
    <IconButton
      icon={playing ? Pause : Play}
      label={label}
      variant="accent"
      size={size * 0.42}
      onPress={onPress}
      style={{ width: size, height: size, borderRadius: size / 2 }}
    />
  );
}

export function DownloadButton({ episode }: { episode: Pick<EpisodeSummary, 'id' | 'title' | 'imageUrl' | 'durationSeconds' | 'show'> }) {
  const { t } = useT();
  const entry = useDownloads((s) => s.items[episode.id]);
  const enqueue = useDownloads((s) => s.enqueue);
  const cancel = useDownloads((s) => s.cancel);
  const retry = useDownloads((s) => s.retry);

  if (entry?.status === 'done') return <IconButton icon={Check} label={t.player.downloaded} color={colors.accentText} onPress={() => router.push('/downloads')} />;
  if (entry?.status === 'downloading' || entry?.status === 'queued') {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={t.common.cancel} onPress={() => cancel(episode.id)} style={styles.downloadProgress}>
        <ActivityIndicator size="small" color={colors.accent} />
        <View style={StyleSheet.absoluteFill}>
          <View style={styles.downloadCancel}>
            <X size={12} color={colors.text} weight="bold" />
          </View>
        </View>
      </Pressable>
    );
  }
  return (
    <IconButton
      icon={DownloadSimple}
      label={t.player.download}
      color={entry?.status === 'failed' ? colors.accentText : colors.text}
      onPress={async () => {
        if (entry?.status === 'failed') return retry(episode.id);
        try {
          await enqueue({
            episodeId: episode.id,
            title: episode.title,
            showTitle: episode.show.title,
            showSlug: episode.show.slug,
            imageUrl: episode.imageUrl ?? episode.show.imageUrl,
            durationSeconds: episode.durationSeconds,
          });
          toast(t.downloads.started);
        } catch (error) {
          if (error instanceof DownloadBlockedError) toast(error.reason === 'wifi' ? t.downloads.wifiRequired : t.downloads.notAllowed);
        }
      }}
    />
  );
}

type EpisodeRowProps = {
  episode: EpisodeSummary;
  showShowTitle?: boolean;
  downloadable?: boolean;
  onLongPress?: () => void;
};

export const EpisodeRow = memo(function EpisodeRow({ episode, showShowTitle, downloadable, onLongPress }: EpisodeRowProps) {
  const { t, locale } = useT();
  const isCurrent = usePlayer((s) => s.current?.kind === 'episode' && s.current.episodeId === episode.id);
  const isPlaying = usePlayer((s) => s.status === 'playing' || s.status === 'loading');
  const meta = [showShowTitle ? episode.show.title : formatShortDate(episode.publishedAt, locale), formatDuration(episode.durationSeconds)]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${episode.title}, ${meta}`}
        onPress={() => router.push(`/episode/${episode.id}`)}
        onLongPress={onLongPress}
        style={({ pressed }) => [styles.rowMain, pressed && { opacity: 0.8 }]}
      >
        <Artwork uri={episode.imageUrl} seed={episode.id} size={64} radius={radius.md} />
        <View style={styles.rowText}>
          <Text style={[styles.rowTitle, isCurrent && { color: colors.accentText }]} numberOfLines={2}>
            {episode.title}
          </Text>
          <Text style={styles.rowMeta} numberOfLines={1}>
            {meta}
          </Text>
        </View>
      </Pressable>
      {downloadable && episode.hasAudio ? <DownloadButton episode={episode} /> : null}
      {episode.hasAudio ? (
        <PlayCircle
          playing={isCurrent && isPlaying}
          label={isCurrent && isPlaying ? t.common.pause : `${t.common.play} ${episode.title}`}
          onPress={() => (isCurrent ? togglePlayback() : void playEpisode(episode))}
        />
      ) : null}
    </View>
  );
});

type ShowTileProps = { show: Pick<ShowSummary, 'id' | 'slug' | 'title' | 'imageUrl'>; width: number; meta?: string; href?: string };

export const ShowTile = memo(function ShowTile({ show, width, meta, href }: ShowTileProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={show.title}
      onPress={() => router.push((href ?? `/show/${show.slug}`) as never)}
      style={({ pressed }) => [{ width }, pressed && { opacity: 0.85 }]}
    >
      <Artwork uri={show.imageUrl} seed={show.slug} size={width} radius={radius.lg} />
      <Text style={styles.tileTitle} numberOfLines={1}>
        {show.title}
      </Text>
      {meta ? (
        <Text style={styles.rowMeta} numberOfLines={1}>
          {meta}
        </Text>
      ) : null}
    </Pressable>
  );
});

export const ShowRow = memo(function ShowRow({ show, right }: { show: ShowSummary; right?: React.ReactNode }) {
  const { t } = useT();
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={show.title}
        onPress={() => router.push(`/show/${show.slug}`)}
        style={({ pressed }) => [styles.rowMain, pressed && { opacity: 0.8 }]}
      >
        <Artwork uri={show.imageUrl} seed={show.slug} size={64} />
        <View style={styles.rowText}>
          <Text style={styles.rowTitle} numberOfLines={1}>
            {show.title}
          </Text>
          <Text style={styles.rowMeta} numberOfLines={1}>
            {show.hosts.length ? fmt(t.common.with, { hosts: show.hosts.join(', ') }) : show.genres.join(' · ')}
          </Text>
        </View>
      </Pressable>
      {right}
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  rowMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minWidth: 0,
  },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { color: colors.text, fontFamily: fonts.bold, fontSize: 16 },
  rowMeta: { color: colors.textMuted, fontFamily: fonts.regular, fontSize: 14 },
  tileTitle: { color: colors.text, fontFamily: fonts.bold, fontSize: 16, marginTop: spacing.sm },
  downloadProgress: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  downloadCancel: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
