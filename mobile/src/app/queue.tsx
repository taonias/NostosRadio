import { router } from 'expo-router';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { playQueueItem } from '@/audio/engine';
import { usePlayer } from '@/audio/store';
import { Artwork } from '@/components/Artwork';
import { ArrowUp, Plus, Queue, X } from '@/components/icons';
import { Sheet } from '@/components/Sheet';
import { EmptyState } from '@/components/states';
import { AppText, Button, IconButton, ToggleRow } from '@/components/ui';
import { useT } from '@/i18n';
import { formatDuration } from '@/lib/format';
import { useSettings } from '@/stores/settings';
import { colors, fonts, radius, spacing } from '@/theme';

export default function QueueSheet() {
  const { t } = useT();
  const queue = usePlayer((s) => s.queue);
  const current = usePlayer((s) => s.current);
  const dequeue = usePlayer((s) => s.dequeue);
  const moveToTop = usePlayer((s) => s.moveToTop);
  const clearQueue = usePlayer((s) => s.clearQueue);
  const autoplay = useSettings((s) => s.autoplay);
  const set = useSettings((s) => s.set);

  return (
    <Sheet
      title={t.queue.title}
      subtitle={t.queue.subtitle}
      right={queue.length ? <Button label={t.common.clear} variant="ghost" compact onPress={clearQueue} /> : null}
    >
      {current ? (
        <View style={styles.current}>
          <Artwork uri={current.imageUrl} seed={current.kind === 'episode' ? current.episodeId : 'live'} size={52} />
          <View style={{ flex: 1 }}>
            <Text style={styles.nowLabel}>{t.home.nowPlaying.toUpperCase()}</Text>
            <Text style={styles.title} numberOfLines={1}>
              {current.title}
            </Text>
          </View>
        </View>
      ) : null}
      <FlatList
        data={queue}
        keyExtractor={(q) => q.id}
        contentContainerStyle={{ paddingHorizontal: spacing.xl }}
        ListEmptyComponent={<EmptyState icon={Queue} title={t.queue.title} body={t.queue.empty} />}
        renderItem={({ item, index }) => (
          <View style={styles.row}>
            <Pressable
              style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, minWidth: 0 }}
              accessibilityRole="button"
              accessibilityLabel={item.title}
              onPress={() => {
                void playQueueItem(item);
                router.back();
              }}
            >
              <Artwork uri={item.imageUrl ?? item.show.imageUrl} seed={item.id} size={52} />
              <View style={{ flex: 1 }}>
                <Text style={styles.title} numberOfLines={1}>
                  {item.title}
                </Text>
                <AppText variant="caption" numberOfLines={1}>
                  {[item.show.title, formatDuration(item.durationSeconds)].filter(Boolean).join(' · ')}
                </AppText>
              </View>
            </Pressable>
            {index > 0 ? <IconButton icon={ArrowUp} label={t.queue.playNext} size={20} color={colors.textMuted} onPress={() => moveToTop(item.id)} /> : null}
            <IconButton icon={X} label={t.common.remove} size={20} color={colors.textMuted} onPress={() => dequeue(item.id)} />
          </View>
        )}
        ListFooterComponent={
          <View style={{ marginTop: spacing.md }}>
            <ToggleRow title={t.queue.autoplay} value={autoplay} onValueChange={(v) => set({ autoplay: v })} />
            <Button
              label={t.queue.addFromLibrary}
              icon={Plus}
              variant="outline"
              style={{ marginTop: spacing.lg }}
              onPress={() => {
                router.back();
                router.push('/(tabs)/library');
              }}
            />
          </View>
        }
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  current: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.xl,
    marginBottom: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.accentSoft,
  },
  nowLabel: { color: colors.accentText, fontFamily: fonts.bold, fontSize: 11, letterSpacing: 1.2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider },
  title: { color: colors.text, fontFamily: fonts.bold, fontSize: 15 },
});
