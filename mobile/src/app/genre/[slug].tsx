import { useLocalSearchParams } from 'expo-router';
import { FlatList, ScrollView, View } from 'react-native';

import { useGenre } from '@/api/hooks';
import { MusicNote } from '@/components/icons';
import { EpisodeRow, ShowTile } from '@/components/rows';
import { Header, Screen, useContentInset } from '@/components/Screen';
import { EmptyState, ErrorState } from '@/components/states';
import { Loading, SectionHeader } from '@/components/ui';
import { tagName, useT } from '@/i18n';
import { spacing } from '@/theme';

export default function GenreScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t, lang } = useT();
  const genre = useGenre(slug);
  const bottom = useContentInset();
  const data = genre.data;

  return (
    <Screen>
      <Header title={data ? tagName(data.tag, lang) : ''} eyebrow={t.search.genres} />
      {genre.isLoading ? (
        <Loading />
      ) : genre.isError || !data ? (
        <ErrorState onRetry={() => void genre.refetch()} />
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: bottom }}>
          {data.shows.length ? (
            <View style={{ marginTop: spacing.md }}>
              <SectionHeader title={t.search.shows} style={{ paddingHorizontal: spacing.xl }} />
              <FlatList
                horizontal
                data={data.shows}
                keyExtractor={(s) => s.id}
                renderItem={({ item }) => <ShowTile show={item} width={140} meta={item.hosts.join(', ')} />}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingHorizontal: spacing.xl, gap: spacing.lg }}
              />
            </View>
          ) : null}
          <View style={{ paddingHorizontal: spacing.xl, marginTop: spacing.xl }}>
            <SectionHeader title={t.search.episodes} />
            {data.episodes.length ? (
              data.episodes.map((e) => <EpisodeRow key={e.id} episode={e} showShowTitle />)
            ) : (
              <EmptyState icon={MusicNote} title={t.show.episodes} body={t.show.noEpisodes} />
            )}
          </View>
        </ScrollView>
      )}
    </Screen>
  );
}
