import { useLocalSearchParams } from 'expo-router';
import { FlatList, Text, View } from 'react-native';

import { useCollection } from '@/api/hooks';
import { toQueueItem, usePlayer } from '@/audio/store';
import { playEpisode } from '@/audio/engine';
import { Artwork } from '@/components/Artwork';
import { Play, Queue } from '@/components/icons';
import { EpisodeRow } from '@/components/rows';
import { Header, Screen, useContentInset } from '@/components/Screen';
import { ErrorState } from '@/components/states';
import { AppText, Button, Loading } from '@/components/ui';
import { fmt, useT } from '@/i18n';
import { toast } from '@/stores/toast';
import { colors, radius, spacing, type } from '@/theme';

export default function CollectionScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t } = useT();
  const collection = useCollection(slug);
  const enqueue = usePlayer((s) => s.enqueue);
  const bottom = useContentInset();
  const data = collection.data;
  const playable = data?.episodes.filter((e) => e.hasAudio) ?? [];

  const playAll = () => {
    const [first, ...rest] = playable;
    if (!first) return;
    void playEpisode(first, { startAt: 0 });
    rest.forEach((e) => enqueue(toQueueItem(e)));
  };

  return (
    <Screen>
      <Header eyebrow={t.discover.collections} />
      {collection.isLoading ? (
        <Loading />
      ) : collection.isError || !data ? (
        <ErrorState onRetry={() => void collection.refetch()} />
      ) : (
        <FlatList
          data={data.episodes}
          keyExtractor={(e) => e.id}
          contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingBottom: bottom }}
          ListHeaderComponent={
            <View style={{ marginBottom: spacing.lg }}>
              <Artwork uri={data.imageUrl} seed={data.slug} radius={radius.xl} style={{ aspectRatio: 1.6 }} />
              <Text style={[type.display, { marginTop: spacing.xl }]}>{data.title.toUpperCase()}</Text>
              {data.subtitle ? <AppText variant="subheading" style={{ color: colors.textMuted, marginTop: 4 }}>{data.subtitle}</AppText> : null}
              <AppText variant="caption" style={{ marginTop: 4 }}>
                {fmt(t.discover.episodes, { n: data.episodes.length })}
              </AppText>
              {data.description ? <AppText style={{ color: colors.textMuted, marginTop: spacing.md, lineHeight: 22 }}>{data.description}</AppText> : null}
              {playable.length ? (
                <View style={{ flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg }}>
                  <Button label={t.common.play} icon={Play} onPress={playAll} style={{ flex: 1 }} />
                  <Button
                    label={t.queue.addToQueue}
                    icon={Queue}
                    variant="outline"
                    style={{ flex: 1 }}
                    onPress={() => {
                      playable.forEach((e) => enqueue(toQueueItem(e)));
                      toast(t.queue.added);
                    }}
                  />
                </View>
              ) : null}
            </View>
          }
          renderItem={({ item }) => <EpisodeRow episode={item} showShowTitle />}
        />
      )}
    </Screen>
  );
}
