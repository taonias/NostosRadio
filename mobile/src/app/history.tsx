import { Alert, FlatList, View } from 'react-native';

import { useClearHistory, useProgress } from '@/api/hooks';
import type { EpisodeSummary } from '@/api/types';
import { ClockCounterClockwise } from '@/components/icons';
import { EpisodeRow } from '@/components/rows';
import { Header, Screen, useContentInset } from '@/components/Screen';
import { EmptyState } from '@/components/states';
import { Button, Loading, ProgressBar } from '@/components/ui';
import { useT } from '@/i18n';
import { useIsSignedIn } from '@/stores/auth';
import { useSettings } from '@/stores/settings';
import { spacing } from '@/theme';

type Entry = { episode: EpisodeSummary; position: number; duration: number | null; completed: boolean };

export default function History() {
  const { t } = useT();
  const signedIn = useIsSignedIn();
  const progress = useProgress(false);
  const clear = useClearHistory();
  const local = useSettings((s) => s.recent);
  const clearLocal = useSettings((s) => s.clearRecent);
  const bottom = useContentInset();

  const entries: Entry[] = signedIn
    ? (progress.data ?? []).map((p) => ({ episode: p.episode, position: p.positionSeconds, duration: p.durationSeconds ?? p.episode.durationSeconds, completed: p.completed }))
    : local.map((r) => ({
        episode: {
          id: r.episodeId,
          slug: '',
          title: r.title,
          imageUrl: r.imageUrl,
          publishedAt: new Date(r.playedAt).toISOString(),
          durationSeconds: r.durationSeconds,
          kind: 'episode',
          show: { id: '', slug: '', title: r.showTitle, imageUrl: r.imageUrl },
          genres: [],
          hasAudio: true,
        },
        position: r.positionSeconds,
        duration: r.durationSeconds,
        completed: false,
      }));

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

  return (
    <Screen>
      <Header title={t.profile.history} right={entries.length ? <Button label={t.common.clear} variant="ghost" compact onPress={confirmClear} /> : null} />
      {signedIn && progress.isLoading ? (
        <Loading />
      ) : (
        <FlatList
          data={entries}
          keyExtractor={(e) => e.episode.id}
          contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingBottom: bottom }}
          ListEmptyComponent={<EmptyState icon={ClockCounterClockwise} title={t.library.emptyTitle} body={t.library.emptyHistory} />}
          renderItem={({ item }) => (
            <View>
              <EpisodeRow episode={item.episode} showShowTitle />
              {item.duration && !item.completed ? (
                <ProgressBar value={item.position / item.duration} height={3} style={{ marginTop: -spacing.sm, marginBottom: spacing.sm, marginLeft: 76 }} />
              ) : null}
            </View>
          )}
        />
      )}
    </Screen>
  );
}
