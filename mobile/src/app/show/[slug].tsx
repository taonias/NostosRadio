import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useAppConfig, useEpisode, useSetReminder, useShow, useShowEpisodes, useToggleFollow } from '@/api/hooks';
import type { ShowDetail } from '@/api/types';
import { Artwork } from '@/components/Artwork';
import { Bell, ChatCircle, Check, MusicNote, Plus, ShareNetwork } from '@/components/icons';
import { EpisodeRow } from '@/components/rows';
import { Header, Screen, useContentInset } from '@/components/Screen';
import { EmptyState, ErrorState } from '@/components/states';
import { AppText, Button, IconButton, Loading, Segmented, Tag } from '@/components/ui';
import { fmt, tagName, useT } from '@/i18n';
import { formatCount, formatShortDate, formatSlots, formatTimeRange } from '@/lib/format';
import { openUrl, share } from '@/lib/navigation';
import { useIsSignedIn } from '@/stores/auth';
import { colors, fonts, radius, spacing, type } from '@/theme';

type Tab = 'episodes' | 'about' | 'tracklist';

function TracklistTab({ show }: { show: ShowDetail }) {
  const { t } = useT();
  const latest = show.latestEpisodes.find((e) => e.hasAudio) ?? show.latestEpisodes[0];
  const episode = useEpisode(latest?.id);
  if (!latest) return <EmptyState icon={MusicNote} title={t.show.tracklist} body={t.show.noTracklist} />;
  if (episode.isLoading) return <Loading />;
  const tracks = episode.data?.tracks ?? [];
  if (!tracks.length) return <EmptyState icon={MusicNote} title={t.show.tracklist} body={t.show.noTracklist} />;
  return (
    <View>
      <AppText variant="caption" style={{ marginBottom: spacing.sm }}>
        {latest.title}
      </AppText>
      {tracks.slice(0, 12).map((track) => (
        <View key={track.id} style={styles.track}>
          <Text style={styles.trackIndex}>{String(track.position).padStart(2, '0')}</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.trackTitle} numberOfLines={1}>
              {track.title}
            </Text>
            <AppText variant="caption" numberOfLines={1}>
              {track.artist}
            </AppText>
          </View>
        </View>
      ))}
      <Button label={t.common.seeAll} variant="outline" onPress={() => router.push(`/tracklist/${latest.id}`)} style={{ marginTop: spacing.lg }} />
    </View>
  );
}

export default function ShowScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t, lang, locale } = useT();
  const signedIn = useIsSignedIn();
  const show = useShow(slug);
  const episodes = useShowEpisodes(slug);
  const appConfig = useAppConfig();
  const follow = useToggleFollow();
  const reminder = useSetReminder();
  const [tab, setTab] = useState<Tab>('episodes');
  const bottom = useContentInset();
  const data = show.data;

  const requireSignIn = (action: () => void) => (signedIn ? action() : router.push('/sign-in'));
  const shareUrl = data?.websiteUrl ?? appConfig.data?.station.websiteUrl;

  return (
    <Screen>
      <Header
        eyebrow={t.show.episodes}
        right={data ? <IconButton icon={ShareNetwork} label={t.common.share} onPress={() => share(data.title, shareUrl)} /> : null}
      />
      {show.isLoading ? (
        <Loading />
      ) : show.isError || !data ? (
        <ErrorState onRetry={() => void show.refetch()} />
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingBottom: bottom }}
          refreshControl={<RefreshControl refreshing={show.isRefetching} onRefresh={() => void Promise.all([show.refetch(), episodes.refetch()])} tintColor={colors.accent} />}
        >
          <Artwork uri={data.imageUrl} seed={data.slug} radius={radius.xl} style={styles.hero} />
          <Text style={[type.display, { marginTop: spacing.xl }]} accessibilityRole="header">
            {data.title.toUpperCase()}
          </Text>
          {data.hosts.length ? (
            <Text style={styles.hosts}>
              {fmt(t.common.with, { hosts: '' }).trim()}{' '}
              {data.hosts.map((host, i) => (
                <Text key={host.id} style={{ color: colors.accentText }} onPress={() => router.push(`/host/${host.slug}`)}>
                  {host.name}
                  {i < data.hosts.length - 1 ? ', ' : ''}
                </Text>
              ))}
            </Text>
          ) : null}
          {data.slots.length ? <AppText variant="caption" style={{ fontSize: 15, marginTop: 4 }}>{formatSlots(data.slots, locale)}</AppText> : null}
          <AppText variant="caption" style={{ marginTop: 4 }}>
            {fmt(t.show.followers, { n: formatCount(data.followerCount, locale) })} · {fmt(t.discover.episodes, { n: data.episodeCount })}
          </AppText>
          {data.tags.length ? (
            <View style={styles.tags}>
              {data.tags.map((tag) => (
                <Pressable key={tag.slug} onPress={() => router.push(`/genre/${tag.slug}`)} accessibilityRole="link">
                  <Tag label={tagName(tag, lang)} />
                </Pressable>
              ))}
            </View>
          ) : null}

          <View style={styles.actions}>
            <Button
              label={data.isFollowing ? t.common.following : t.common.follow}
              icon={data.isFollowing ? Check : Plus}
              variant={data.isFollowing ? 'surface' : 'primary'}
              style={{ flex: 1 }}
              onPress={() => requireSignIn(() => follow.mutate({ showId: data.id, slug: data.slug, follow: !data.isFollowing }))}
            />
            <Button
              label={data.reminderLeadMinutes !== null ? t.show.reminderOn : t.show.remindMe}
              icon={Bell}
              variant="outline"
              style={{ flex: 1 }}
              onPress={() => requireSignIn(() => reminder.mutate({ showId: data.id, slug: data.slug, leadMinutes: data.reminderLeadMinutes !== null ? null : 10 }))}
            />
          </View>
          {data.requestsEnabled && appConfig.data?.features.trackRequests ? (
            <Button
              label={t.show.requestTrack}
              icon={ChatCircle}
              variant="ghost"
              compact
              style={{ alignSelf: 'flex-start', paddingHorizontal: 0, marginTop: spacing.sm }}
              onPress={() => requireSignIn(() => router.push({ pathname: '/request-track', params: { showId: data.id, title: data.title } }))}
            />
          ) : null}

          <Segmented
            style={{ marginTop: spacing.xl, marginBottom: spacing.md }}
            value={tab}
            onChange={setTab}
            options={[
              { value: 'episodes', label: t.show.episodes },
              { value: 'about', label: t.show.about },
              { value: 'tracklist', label: t.show.tracklist },
            ]}
          />

          {tab === 'episodes' ? (
            episodes.isLoading ? (
              <Loading />
            ) : episodes.data?.items.length ? (
              episodes.data.items.map((e) => <EpisodeRow key={e.id} episode={e} downloadable={data.allowDownloads && appConfig.data?.features.downloads !== false} />)
            ) : (
              <EmptyState icon={MusicNote} title={t.show.episodes} body={t.show.noEpisodes} />
            )
          ) : tab === 'about' ? (
            <View style={{ gap: spacing.lg }}>
              {data.description ? <AppText style={{ color: colors.textMuted, lineHeight: 24 }}>{data.description}</AppText> : null}
              {data.upcoming.length ? (
                <View>
                  <AppText variant="heading" style={{ marginBottom: spacing.sm }}>
                    {t.show.upcoming}
                  </AppText>
                  {data.upcoming.slice(0, 5).map((u) => (
                    <View key={u.startsAt} style={styles.upcoming}>
                      <AppText variant="bodyStrong">{formatShortDate(u.startsAt, locale)}</AppText>
                      <AppText variant="mono">{formatTimeRange(u.startsAt, u.endsAt, locale)}</AppText>
                    </View>
                  ))}
                </View>
              ) : null}
              {data.hosts.map((host) => (
                <Pressable key={host.id} style={styles.host} onPress={() => router.push(`/host/${host.slug}`)} accessibilityRole="button">
                  <Artwork uri={host.imageUrl} seed={host.slug} size={56} radius={28} />
                  <View style={{ flex: 1 }}>
                    <AppText variant="bodyStrong">{host.name}</AppText>
                    {host.city ? <AppText variant="caption">{host.city}</AppText> : null}
                  </View>
                </Pressable>
              ))}
              {data.websiteUrl ? <Button label={t.show.website} variant="outline" onPress={() => openUrl(data.websiteUrl)} /> : null}
            </View>
          ) : (
            <TracklistTab show={data} />
          )}
        </ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { width: '100%', aspectRatio: 1.4 },
  hosts: { color: colors.textMuted, fontFamily: fonts.regular, fontSize: 16, marginTop: spacing.sm },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  actions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.xl },
  track: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  trackIndex: { color: colors.textFaint, fontFamily: fonts.mono, fontSize: 14, width: 26 },
  trackTitle: { color: colors.text, fontFamily: fonts.bold, fontSize: 15 },
  upcoming: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider },
  host: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
