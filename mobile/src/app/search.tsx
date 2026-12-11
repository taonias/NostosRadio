import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { useSearch } from '@/api/hooks';
import { Artwork } from '@/components/Artwork';
import { CaretLeft, MagnifyingGlass, MusicNote, X } from '@/components/icons';
import { EpisodeRow, ShowRow } from '@/components/rows';
import { Screen, useContentInset } from '@/components/Screen';
import { EmptyState } from '@/components/states';
import { AppText, Chip, IconButton, Loading, SectionHeader } from '@/components/ui';
import { fmt, tagName, useT } from '@/i18n';
import { formatClock } from '@/lib/format';
import { useSettings } from '@/stores/settings';
import { colors, fonts, radius, spacing } from '@/theme';

type Filter = 'all' | 'shows' | 'episodes' | 'tracks' | 'hosts';

function useDebounced<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

export default function Search() {
  const { t, lang } = useT();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const debounced = useDebounced(query.trim(), 300);
  const search = useSearch(debounced);
  const bottom = useContentInset();
  const reduceMotion = useSettings((s) => s.reduceMotion);
  const r = debounced.length >= 2 ? search.data : undefined;
  const show = (f: Filter) => filter === 'all' || filter === f;
  const total = r ? r.shows.length + r.episodes.length + r.tracks.length + r.hosts.length + r.genres.length : 0;

  return (
    <Screen>
      <View style={styles.bar}>
        <IconButton icon={CaretLeft} label={t.common.back} size={26} onPress={() => router.back()} />
        <View style={styles.inputWrap}>
          <MagnifyingGlass size={20} color={colors.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t.search.placeholder}
            placeholderTextColor={colors.textMuted}
            autoFocus
            autoCorrect={false}
            returnKeyType="search"
            style={styles.input}
            accessibilityLabel={t.search.placeholder}
          />
          {query ? <IconButton icon={X} label={t.common.clear} size={18} onPress={() => setQuery('')} /> : null}
        </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters} style={{ flexGrow: 0 }}>
        {(['all', 'shows', 'episodes', 'tracks', 'hosts'] as Filter[]).map((f) => (
          <Chip key={f} label={f === 'all' ? t.common.all : t.search[f]} selected={filter === f} onPress={() => setFilter(f)} />
        ))}
      </ScrollView>

      <ScrollView keyboardShouldPersistTaps="handled" onScrollBeginDrag={Keyboard.dismiss} contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingBottom: bottom }}>
        {debounced.length < 2 ? (
          <EmptyState icon={MagnifyingGlass} title={t.search.placeholder} body={t.search.hint} />
        ) : search.isLoading && !r ? (
          <Loading />
        ) : !r || total === 0 ? (
          <EmptyState icon={MagnifyingGlass} title={fmt(t.search.noResults, { q: debounced })} body={t.search.hint} />
        ) : (
          <View style={{ opacity: search.isFetching && !reduceMotion ? 0.7 : 1 }}>
            {show('shows') && r.shows.length ? (
              <View style={styles.section}>
                <SectionHeader title={t.search.shows} />
                {r.shows.map((s) => (
                  <ShowRow key={s.id} show={s} />
                ))}
              </View>
            ) : null}
            {show('episodes') && r.episodes.length ? (
              <View style={styles.section}>
                <SectionHeader title={t.search.episodes} />
                {r.episodes.map((e) => (
                  <EpisodeRow key={e.id} episode={e} showShowTitle />
                ))}
              </View>
            ) : null}
            {show('tracks') && r.tracks.length ? (
              <View style={styles.section}>
                <SectionHeader title={t.search.tracks} />
                {r.tracks.map((track, i) => (
                  <Pressable key={`${track.episodeId}-${i}`} style={styles.row} onPress={() => router.push(`/episode/${track.episodeId}`)} accessibilityRole="button">
                    <View style={styles.trackIcon}>
                      <MusicNote size={22} color={colors.accentText} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.title} numberOfLines={1}>
                        {track.artist} — {track.title}
                      </Text>
                      <AppText variant="caption" numberOfLines={1}>
                        {track.episodeTitle}
                        {track.offsetSeconds !== null ? ` · ${formatClock(track.offsetSeconds)}` : ''}
                      </AppText>
                    </View>
                  </Pressable>
                ))}
              </View>
            ) : null}
            {show('hosts') && r.hosts.length ? (
              <View style={styles.section}>
                <SectionHeader title={t.search.hosts} />
                {r.hosts.map((host) => (
                  <Pressable key={host.id} style={styles.row} onPress={() => router.push(`/host/${host.slug}`)} accessibilityRole="button">
                    <Artwork uri={host.imageUrl} seed={host.slug} size={52} radius={26} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.title}>{host.name}</Text>
                      {host.city ? <AppText variant="caption">{host.city}</AppText> : null}
                    </View>
                  </Pressable>
                ))}
              </View>
            ) : null}
            {filter === 'all' && r.genres.length ? (
              <View style={styles.section}>
                <SectionHeader title={t.search.genres} />
                <View style={styles.genres}>
                  {r.genres.map((g) => (
                    <Chip key={g.slug} label={tagName(g, lang)} onPress={() => router.push(`/genre/${g.slug}`)} />
                  ))}
                </View>
              </View>
            ) : null}
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', paddingLeft: spacing.sm, paddingRight: spacing.xl, paddingVertical: spacing.sm, gap: spacing.xs },
  inputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    paddingLeft: spacing.lg,
    paddingRight: spacing.xs,
    minHeight: 50,
  },
  input: { flex: 1, color: colors.text, fontFamily: fonts.regular, fontSize: 17, paddingVertical: spacing.sm },
  filters: { paddingHorizontal: spacing.xl, gap: spacing.sm, paddingVertical: spacing.md },
  section: { marginTop: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider },
  trackIcon: { width: 52, height: 52, borderRadius: radius.md, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontFamily: fonts.bold, fontSize: 16 },
  genres: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
