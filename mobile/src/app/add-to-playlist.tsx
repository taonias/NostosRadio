import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { useCreatePlaylist, usePlaylistItem, usePlaylists } from '@/api/hooks';
import { Artwork } from '@/components/Artwork';
import { Plus } from '@/components/icons';
import { Sheet } from '@/components/Sheet';
import { TextPrompt } from '@/components/TextPrompt';
import { AppText, Loading } from '@/components/ui';
import { fmt, useT } from '@/i18n';
import { toast } from '@/stores/toast';
import { colors, fonts, radius, spacing } from '@/theme';

export default function AddToPlaylist() {
  const { episodeId } = useLocalSearchParams<{ episodeId: string }>();
  const { t } = useT();
  const playlists = usePlaylists();
  const addItem = usePlaylistItem();
  const create = useCreatePlaylist();
  const [prompt, setPrompt] = useState(false);

  const add = (playlistId: string, name: string) =>
    addItem.mutate(
      { playlistId, episodeId, add: true },
      {
        onSuccess: () => {
          toast(fmt(t.library.added, { name }));
          router.back();
        },
        onError: () => toast(t.common.somethingWrong),
      },
    );

  return (
    <Sheet title={t.library.addToPlaylist}>
      {playlists.isLoading ? (
        <Loading />
      ) : (
        <FlatList
          data={playlists.data ?? []}
          keyExtractor={(p) => p.id}
          contentContainerStyle={{ paddingHorizontal: spacing.xl }}
          ListHeaderComponent={
            <Pressable style={styles.row} onPress={() => setPrompt(true)} accessibilityRole="button">
              <View style={styles.new}>
                <Plus size={24} color={colors.textMuted} />
              </View>
              <Text style={styles.title}>{t.library.newPlaylist}</Text>
            </Pressable>
          }
          renderItem={({ item }) => (
            <Pressable style={styles.row} onPress={() => add(item.id, item.name)} accessibilityRole="button" disabled={addItem.isPending}>
              <Artwork uri={item.imageUrl} seed={item.id} size={52} />
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{item.name}</Text>
                <AppText variant="caption">{fmt(t.library.items, { n: item.count })}</AppText>
              </View>
            </Pressable>
          )}
        />
      )}
      <TextPrompt
        visible={prompt}
        title={t.library.newPlaylist}
        placeholder={t.library.playlistName}
        onClose={() => setPrompt(false)}
        onSubmit={(name) => {
          setPrompt(false);
          create.mutate(name, { onSuccess: (playlist) => add(playlist.id, playlist.name) });
        }}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider },
  new: { width: 52, height: 52, borderRadius: radius.md, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.textFaint, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontFamily: fonts.bold, fontSize: 16 },
});
