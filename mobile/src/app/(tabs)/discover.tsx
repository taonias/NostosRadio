import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { useDiscover, useInbox } from '@/api/hooks';
import type { Pick, Tag } from '@/api/types';
import { Bell, MagnifyingGlass, Ticket, Trophy } from '@/components/icons';
import { EpisodeRow, ShowTile } from '@/components/rows';
import { PageTitle, Screen, useContentInset } from '@/components/Screen';
import { ErrorState, OfflineBanner } from '@/components/states';
import { Chip, IconButton, Loading, SectionHeader } from '@/components/ui';
import { fmt, tagName, useT } from '@/i18n';
import { openPick } from '@/lib/navigation';
import { colors, fonts, radius, spacing } from '@/theme';

const genreGradients: [string, string][] = [
  ['#7A1114', '#2E3233'],
  ['#FF4247', '#A3141A'],
  ['#C41D22', '#3A3E40'],
  ['#4A4E50', '#2E3233'],
];

function GenreTile({ tag, index, width }: { tag: Tag; index: number; width: number }) {
  const { lang } = useT();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={tagName(tag, lang)}
      onPress={() => router.push(`/genre/${tag.slug}`)}
      style={({ pressed }) => [{ width, height: 100, borderRadius: radius.lg, overflow: 'hidden' }, pressed && { opacity: 0.85 }]}
    >
      <LinearGradient colors={genreGradients[index % genreGradients.length]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <Text style={styles.genreLabel}>{tagName(tag, lang)}</Text>
    </Pressable>
  );
}

function PickCard({ pick, width }: { pick: Pick; width: number }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={pick.title} onPress={() => openPick(pick)} style={[styles.pick, { width }]}>
      {pick.imageUrl ? <Image source={{ uri: pick.imageUrl }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
      <LinearGradient
        colors={pick.imageUrl ? ['rgba(0,0,0,0.05)', 'rgba(0,0,0,0.8)'] : ['#000000', '#3A1012', '#ED2227']}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.pickText}>
        <Text style={styles.pickTitle} numberOfLines={2}>
          {pick.title.toUpperCase()}
        </Text>
        {pick.subtitle ? (
          <Text style={styles.pickSubtitle} numberOfLines={1}>
            {pick.subtitle.toUpperCase()}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

export default function Discover() {
  const { t, lang } = useT();
  const { width } = useWindowDimensions();
  const discover = useDiscover();
  const inbox = useInbox();
  const bottom = useContentInset(true);
  const data = discover.data;
  const tileWidth = (width - spacing.xl * 2 - spacing.md) / 2;
  const picks = [...(data?.hero ?? []), ...(data?.picks ?? [])];
  const unread = inbox.data?.some((n) => !n.isRead) ?? false;

  return (
    <Screen>
      <PageTitle
        title={t.discover.title}
        right={
          <View>
            <IconButton icon={Bell} label={t.alerts.title} variant="surface" onPress={() => router.push('/notifications')} />
            {unread ? <View style={styles.badge} /> : null}
          </View>
        }
      />
      <ScrollView
        contentContainerStyle={{ paddingBottom: bottom }}
        refreshControl={<RefreshControl refreshing={discover.isRefetching} onRefresh={() => void discover.refetch()} tintColor={colors.accent} />}
      >
        <Pressable accessibilityRole="search" onPress={() => router.push('/search')} style={styles.search}>
          <MagnifyingGlass size={22} color={colors.textMuted} />
          <Text style={styles.searchText}>{t.discover.searchPlaceholder}</Text>
        </Pressable>
        <OfflineBanner />

        {discover.isLoading ? (
          <Loading />
        ) : discover.isError || !data ? (
          <ErrorState onRetry={() => void discover.refetch()} />
        ) : (
          <>
            {data.moods.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.moods}>
                {data.moods.map((mood, i) => (
                  <Chip key={mood.slug} label={tagName(mood, lang)} selected={i === 0} onPress={() => router.push(`/genre/${mood.slug}`)} />
                ))}
              </ScrollView>
            ) : null}

            {picks.length ? (
              <View style={styles.section}>
                <SectionHeader title={t.discover.editorsPicks} style={styles.inset} />
                <FlatList
                  horizontal
                  data={picks}
                  keyExtractor={(p) => p.id}
                  renderItem={({ item }) => <PickCard pick={item} width={width - spacing.xl * 2} />}
                  showsHorizontalScrollIndicator={false}
                  snapToInterval={width - spacing.xl * 2 + spacing.md}
                  decelerationRate="fast"
                  contentContainerStyle={{ paddingHorizontal: spacing.xl, gap: spacing.md }}
                />
              </View>
            ) : null}

            <View style={[styles.section, styles.inset]}>
              <SectionHeader title={t.discover.browseGenres} />
              <View style={styles.grid}>
                {data.genres.map((tag, i) => (
                  <GenreTile key={tag.slug} tag={tag} index={i} width={tileWidth} />
                ))}
              </View>
            </View>

            {data.latest.length ? (
              <View style={[styles.section, styles.inset]}>
                <SectionHeader title={t.discover.latest} />
                {data.latest.slice(0, 6).map((e) => (
                  <EpisodeRow key={e.id} episode={e} showShowTitle />
                ))}
              </View>
            ) : null}

            {data.collections.length ? (
              <View style={styles.section}>
                <SectionHeader title={t.discover.collections} style={styles.inset} />
                <FlatList
                  horizontal
                  data={data.collections}
                  keyExtractor={(c) => c.id}
                  renderItem={({ item }) => (
                    <ShowTile
                      show={{ id: item.id, slug: item.slug, title: item.title, imageUrl: item.imageUrl }}
                      width={160}
                      meta={fmt(t.discover.episodes, { n: item.episodeCount })}
                      href={`/collection/${item.slug}`}
                    />
                  )}
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ paddingHorizontal: spacing.xl, gap: spacing.lg }}
                />
              </View>
            ) : null}

            {data.popular.length ? (
              <View style={[styles.section, styles.inset]}>
                <SectionHeader title={t.discover.popular} />
                {data.popular.slice(0, 5).map((e) => (
                  <EpisodeRow key={e.id} episode={e} showShowTitle />
                ))}
              </View>
            ) : null}

            {data.shows.length ? (
              <View style={styles.section}>
                <SectionHeader title={t.discover.shows} style={styles.inset} />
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

            {data.competitions.length || data.events.length ? (
              <View style={[styles.section, styles.inset, { flexDirection: 'row', gap: spacing.md }]}>
                {data.competitions.length ? (
                  <Pressable style={styles.promo} onPress={() => router.push('/competitions')} accessibilityRole="button">
                    <Trophy size={28} color={colors.accentText} />
                    <Text style={styles.promoTitle}>{t.discover.competitions}</Text>
                    <Text style={styles.promoMeta} numberOfLines={2}>
                      {data.competitions[0].title}
                    </Text>
                  </Pressable>
                ) : null}
                {data.events.length ? (
                  <Pressable style={styles.promo} onPress={() => router.push({ pathname: '/competitions', params: { tab: 'events' } })} accessibilityRole="button">
                    <Ticket size={28} color={colors.accentText} />
                    <Text style={styles.promoTitle}>{t.discover.events}</Text>
                    <Text style={styles.promoMeta} numberOfLines={2}>
                      {data.events[0].title}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  badge: { position: 'absolute', top: 8, right: 10, width: 9, height: 9, borderRadius: 5, backgroundColor: colors.accent },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.xl,
    marginBottom: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    minHeight: 54,
  },
  searchText: { color: colors.textMuted, fontFamily: fonts.regular, fontSize: 17 },
  moods: { paddingHorizontal: spacing.xl, gap: spacing.sm },
  section: { marginTop: spacing.xxl },
  inset: { paddingHorizontal: spacing.xl },
  pick: { height: 206, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.surface, justifyContent: 'flex-end' },
  pickText: { padding: spacing.xl, gap: 4 },
  pickTitle: { color: colors.text, fontFamily: fonts.bold, fontSize: 24, letterSpacing: 0.5 },
  pickSubtitle: { color: 'rgba(255,255,255,0.85)', fontFamily: fonts.bold, fontSize: 13, letterSpacing: 0.8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  genreLabel: { position: 'absolute', left: spacing.lg, bottom: spacing.md, color: colors.text, fontFamily: fonts.bold, fontSize: 16 },
  promo: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.xs },
  promoTitle: { color: colors.text, fontFamily: fonts.bold, fontSize: 16, marginTop: spacing.sm },
  promoMeta: { color: colors.textMuted, fontFamily: fonts.regular, fontSize: 13 },
});
