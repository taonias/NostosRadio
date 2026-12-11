import { Paths } from 'expo-file-system';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { playEpisode } from '@/audio/engine';
import { Artwork } from '@/components/Artwork';
import { ArrowClockwise, DownloadSimple, Trash } from '@/components/icons';
import { Header, Screen, useContentInset } from '@/components/Screen';
import { EmptyState } from '@/components/states';
import { AppText, Card, IconButton, ProgressBar, ToggleRow } from '@/components/ui';
import { fmt, useT } from '@/i18n';
import { formatBytes, formatDuration } from '@/lib/format';
import { useDownloads, type DownloadEntry } from '@/stores/downloads';
import { useSettings } from '@/stores/settings';
import { colors, fonts, spacing } from '@/theme';

function freeSpace(): number {
  try {
    return Paths.availableDiskSpace;
  } catch {
    return 0;
  }
}

function DownloadRow({ entry }: { entry: DownloadEntry }) {
  const { t } = useT();
  const remove = useDownloads((s) => s.remove);
  const retry = useDownloads((s) => s.retry);
  const cancel = useDownloads((s) => s.cancel);

  const status =
    entry.status === 'done'
      ? fmt(t.downloads.done, { size: formatBytes(entry.sizeBytes) })
      : entry.status === 'downloading'
        ? fmt(t.downloads.downloading, { pct: Math.round(entry.progress * 100) })
        : entry.status === 'queued'
          ? t.downloads.queued
          : t.downloads.failed;

  const play = () =>
    void playEpisode({
      id: entry.episodeId,
      title: entry.title,
      imageUrl: entry.imageUrl,
      durationSeconds: entry.durationSeconds,
      show: { id: '', slug: entry.showSlug, title: entry.showTitle, imageUrl: entry.imageUrl },
    });

  const confirmRemove = () =>
    Alert.alert(entry.title, undefined, [
      { text: t.common.cancel, style: 'cancel' },
      { text: t.common.delete, style: 'destructive', onPress: () => remove(entry.episodeId) },
    ]);

  return (
    <View style={styles.row}>
      <Pressable
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, minWidth: 0 }}
        accessibilityRole="button"
        accessibilityLabel={`${entry.title}, ${status}`}
        onPress={entry.status === 'done' ? play : entry.status === 'failed' ? () => retry(entry.episodeId) : () => router.push(`/episode/${entry.episodeId}`)}
      >
        <Artwork uri={entry.imageUrl} seed={entry.episodeId} size={64} />
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={styles.title} numberOfLines={1}>
            {entry.title}
          </Text>
          <AppText variant="caption" numberOfLines={1}>
            {[entry.showTitle, formatDuration(entry.durationSeconds)].filter(Boolean).join(' · ')}
          </AppText>
          <Text style={[styles.status, entry.status === 'failed' && { color: colors.accentText }, entry.status === 'done' && { color: colors.textMuted }]}>{status}</Text>
          {entry.status === 'downloading' ? <ProgressBar value={entry.progress} height={3} /> : null}
        </View>
      </Pressable>
      {entry.status === 'downloading' || entry.status === 'queued' ? (
        <Pressable onPress={() => cancel(entry.episodeId)} accessibilityRole="button" accessibilityLabel={t.common.cancel} hitSlop={10}>
          <ActivityIndicator color={colors.accent} />
        </Pressable>
      ) : entry.status === 'failed' ? (
        <IconButton icon={ArrowClockwise} label={t.common.retry} onPress={() => retry(entry.episodeId)} />
      ) : (
        <IconButton icon={Trash} label={t.common.delete} color={colors.textMuted} onPress={confirmRemove} />
      )}
    </View>
  );
}

export default function Downloads() {
  const { t } = useT();
  const items = useDownloads((s) => s.items);
  const wifiOnly = useSettings((s) => s.downloadWifiOnly);
  const deleteAfter = useSettings((s) => s.deleteAfterPlaying);
  const set = useSettings((s) => s.set);
  const bottom = useContentInset();

  const list = useMemo(() => Object.values(items).sort((a, b) => b.createdAt - a.createdAt), [items]);
  const used = list.reduce((sum, d) => sum + (d.status === 'done' ? d.sizeBytes : 0), 0);
  const free = freeSpace();

  return (
    <Screen>
      <Header title={t.downloads.title} />
      <FlatList
        data={list}
        keyExtractor={(d) => d.episodeId}
        contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingBottom: bottom }}
        ListHeaderComponent={
          <View style={{ gap: spacing.lg, marginBottom: spacing.lg }}>
            <Card style={{ gap: spacing.sm }}>
              <View style={styles.storageHeader}>
                <AppText variant="bodyStrong">{t.downloads.storage}</AppText>
                <AppText variant="caption">{fmt(t.downloads.storageUsed, { used: formatBytes(used), free: free ? formatBytes(free) : '—' })}</AppText>
              </View>
              <ProgressBar value={free ? used / (used + free) : 0} height={6} />
              <AppText variant="caption">{t.downloads.storageNote}</AppText>
            </Card>
            <View>
              <ToggleRow title={t.downloads.wifiOnly} subtitle={t.downloads.wifiOnlyBody} value={wifiOnly} onValueChange={(v) => set({ downloadWifiOnly: v })} />
              <ToggleRow title={t.downloads.deleteAfter} subtitle={t.downloads.deleteAfterBody} value={deleteAfter} onValueChange={(v) => set({ deleteAfterPlaying: v })} />
            </View>
            {list.length ? <AppText variant="heading">{t.downloads.downloaded}</AppText> : null}
          </View>
        }
        ListEmptyComponent={<EmptyState icon={DownloadSimple} title={t.library.emptyTitle} body={t.downloads.empty} action={t.library.explore} onAction={() => router.push('/(tabs)/discover')} />}
        renderItem={({ item }) => <DownloadRow entry={item} />}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider },
  title: { color: colors.text, fontFamily: fonts.bold, fontSize: 16 },
  status: { color: colors.accentText, fontFamily: fonts.medium, fontSize: 13 },
  storageHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
