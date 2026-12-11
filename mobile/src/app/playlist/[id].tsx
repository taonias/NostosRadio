import { router, useLocalSearchParams } from 'expo-router';
import { Alert, FlatList, Text, View } from 'react-native';

import { useDeletePlaylist, usePlaylist, usePlaylistItem } from '@/api/hooks';
import { playEpisode } from '@/audio/engine';
import { toQueueItem, usePlayer } from '@/audio/store';
import { Artwork } from '@/components/Artwork';
import { Play, Plus, Trash } from '@/components/icons';
import { EpisodeRow } from '@/components/rows';
import { Header, Screen, useContentInset } from '@/components/Screen';
import { EmptyState, ErrorState } from '@/components/states';
import { AppText, Button, IconButton, Loading } from '@/components/ui';
import { fmt, useT } from '@/i18n';
import { colors, radius, spacing, type } from '@/theme';

export default function PlaylistScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useT();
  const playlist = usePlaylist(id);
  const remove = usePlaylistItem();
  const deletePlaylist = useDeletePlaylist();
  const enqueue = usePlayer((s) => s.enqueue);
  const bottom = useContentInset();
  const data = playlist.data;
  const playable = data?.episodes.filter((e) => e.hasAudio) ?? [];

  const playAll = () => {
    const [first, ...rest] = playable;
    if (!first) return;
    void playEpisode(first, { startAt: 0 });
    rest.forEach((e) => enqueue(toQueueItem(e)));
  };

  const confirmDelete = () =>
    data &&
    Alert.alert(data.name, undefined, [
      { text: t.common.cancel, style: 'cancel' },
      {
        text: t.common.delete,
        style: 'destructive',
        onPress: () => deletePlaylist.mutate(data.id, { onSuccess: () => router.back() }),
      },
    ]);

  return (
    <Screen>
      <Header eyebrow={t.library.playlists} right={data ? <IconButton icon={Trash} label={t.common.delete} color={colors.textMuted} onPress={confirmDelete} /> : null} />
      {playlist.isLoading ? (
        <Loading />
      ) : playlist.isError || !data ? (
        <ErrorState onRetry={() => void playlist.refetch()} />
      ) : (
        <FlatList
          data={data.episodes}
          keyExtractor={(e) => e.id}
          contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingBottom: bottom }}
          ListHeaderComponent={
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg, marginBottom: spacing.lg }}>
              <Artwork uri={data.episodes[0]?.imageUrl} seed={data.id} size={110} radius={radius.lg} />
              <View style={{ flex: 1, gap: spacing.xs }}>
                <Text style={type.title} numberOfLines={2}>
                  {data.name}
                </Text>
                <AppText variant="caption">{fmt(t.library.items, { n: data.episodes.length })}</AppText>
                {playable.length ? <Button label={t.common.play} icon={Play} compact onPress={playAll} style={{ alignSelf: 'flex-start', marginTop: spacing.sm }} /> : null}
              </View>
            </View>
          }
          ListEmptyComponent={<EmptyState icon={Plus} title={t.library.emptyTitle} body={t.queue.empty} action={t.library.explore} onAction={() => router.push('/(tabs)/discover')} />}
          renderItem={({ item }) => (
            <EpisodeRow
              episode={item}
              showShowTitle
              onLongPress={() =>
                Alert.alert(item.title, undefined, [
                  { text: t.common.cancel, style: 'cancel' },
                  { text: t.common.remove, style: 'destructive', onPress: () => remove.mutate({ playlistId: data.id, episodeId: item.id, add: false }) },
                ])
              }
            />
          )}
        />
      )}
    </Screen>
  );
}
