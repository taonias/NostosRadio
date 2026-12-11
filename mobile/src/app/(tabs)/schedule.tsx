import { router } from 'expo-router';
import { memo, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useGenres, useReminders, useSchedule, useSetReminder } from '@/api/hooks';
import type { ScheduleItem } from '@/api/types';
import { playLive } from '@/audio/engine';
import { Bell, CalendarBlank, SlidersHorizontal } from '@/components/icons';
import { PageTitle, Screen, useContentInset } from '@/components/Screen';
import { EmptyState, ErrorState, OfflineBanner } from '@/components/states';
import { Chip, IconButton, LiveBadge, Loading } from '@/components/ui';
import { fmt, tagName, useT } from '@/i18n';
import { addDays, dateKeyToDate, formatLongDate, formatMinutes, formatTime, stationDateKey } from '@/lib/format';
import { useNow } from '@/lib/useNow';
import { useIsSignedIn } from '@/stores/auth';
import { toast } from '@/stores/toast';
import { colors, fonts, radius, spacing } from '@/theme';

const DAYS = 7;

const ScheduleRow = memo(function ScheduleRow({ item, reminded, now, onRemind }: { item: ScheduleItem; reminded: boolean; now: number; onRemind: (item: ScheduleItem) => void }) {
  const { t, locale } = useT();
  const past = Date.parse(item.endsAt) <= now;
  const live = Date.parse(item.startsAt) <= now && !past;
  const minutes = Math.round((Date.parse(item.endsAt) - Date.parse(item.startsAt)) / 60_000);
  const meta = [item.genres[0], item.hosts.length ? fmt(t.common.with, { hosts: item.hosts.join(', ') }) : null, formatMinutes(minutes)]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={styles.row}>
      <Text style={styles.time}>{formatTime(item.startsAt, locale)}</Text>
      <View style={[styles.card, live && styles.cardLive, past && styles.cardPast]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${formatTime(item.startsAt, locale)} ${item.title}${live ? `, ${t.common.liveNow}` : ''}`}
          onPress={() => (live ? (void playLive(), router.push('/player')) : item.showSlug ? router.push(`/show/${item.showSlug}`) : undefined)}
          style={({ pressed }) => [{ flex: 1, gap: 4 }, pressed && { opacity: 0.85 }]}
        >
          {live ? <LiveBadge label={t.common.liveNow} /> : null}
          <Text style={[styles.cardTitle, past && styles.pastText]} numberOfLines={1}>
            {item.title}
          </Text>
          <Text style={[styles.cardMeta, past && styles.pastText]} numberOfLines={1}>
            {[item.isReplay ? t.common.replay : null, item.isSpecial ? t.common.special : null, meta].filter(Boolean).join(' · ')}
          </Text>
        </Pressable>
        {!past && !live && item.showId && !item.isFallback ? (
          <IconButton
            icon={Bell}
            label={reminded ? t.schedule.reminderSet : t.schedule.remind}
            weight={reminded ? 'fill' : 'regular'}
            color={reminded ? colors.accentText : colors.text}
            onPress={() => onRemind(item)}
          />
        ) : null}
      </View>
    </View>
  );
});

export default function Schedule() {
  const { t, lang, locale } = useT();
  const today = stationDateKey();
  const [selected, setSelected] = useState(today);
  const [showFilters, setShowFilters] = useState(false);
  const [genre, setGenre] = useState<string | null>(null);
  const schedule = useSchedule(today, DAYS);
  const genres = useGenres();
  const signedIn = useIsSignedIn();
  const reminders = useReminders();
  const setReminder = useSetReminder();
  const bottom = useContentInset(true);

  const days = useMemo(() => Array.from({ length: DAYS }, (_, i) => addDays(today, i)), [today]);
  const remindedShows = useMemo(() => new Set((reminders.data ?? []).map((r) => r.show.id)), [reminders.data]);
  const items = useMemo(() => {
    const day = schedule.data?.find((d) => d.date === selected);
    return (day?.items ?? []).filter((i) => !genre || i.genres.includes(genre));
  }, [schedule.data, selected, genre]);
  const now = useNow(30_000);

  const onRemind = (item: ScheduleItem) => {
    if (!signedIn) {
      router.push('/sign-in');
      return;
    }
    if (!item.showId) return;
    const on = remindedShows.has(item.showId);
    setReminder.mutate({ showId: item.showId, slug: item.showSlug ?? undefined, leadMinutes: on ? null : 10 });
    if (!on) toast(t.schedule.reminderSet);
  };

  return (
    <Screen>
      <PageTitle
        kicker={formatLongDate(dateKeyToDate(selected), locale)}
        title={t.schedule.title}
        right={<IconButton icon={SlidersHorizontal} label={t.schedule.filterGenres} variant="surface" color={genre ? colors.accentText : colors.text} onPress={() => setShowFilters((v) => !v)} />}
      />
      <View style={styles.week}>
        {days.map((key) => {
          const date = dateKeyToDate(key);
          const active = key === selected;
          const weekday = new Intl.DateTimeFormat(locale, { weekday: 'narrow', timeZone: 'UTC' }).format(date);
          return (
            <Pressable
              key={key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={formatLongDate(date, locale)}
              onPress={() => setSelected(key)}
              style={[styles.day, active && styles.dayActive]}
            >
              <Text style={[styles.dayName, active && { color: colors.text }]}>{weekday}</Text>
              <Text style={styles.dayNumber}>{date.getUTCDate()}</Text>
            </Pressable>
          );
        })}
      </View>
      {showFilters ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
          <Chip label={t.common.all} selected={!genre} onPress={() => setGenre(null)} />
          {(genres.data ?? [])
            .filter((g) => g.kind === 'genre')
            .map((g) => (
              <Chip key={g.slug} label={tagName(g, lang)} selected={genre === g.slug} onPress={() => setGenre(g.slug)} />
            ))}
        </ScrollView>
      ) : null}
      <OfflineBanner />
      {schedule.isLoading ? (
        <Loading />
      ) : schedule.isError ? (
        <ErrorState onRetry={() => void schedule.refetch()} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(i) => `${i.startsAt}-${i.title}`}
          renderItem={({ item }) => <ScheduleRow item={item} reminded={item.showId ? remindedShows.has(item.showId) : false} now={now} onRemind={onRemind} />}
          contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingBottom: bottom, paddingTop: spacing.sm }}
          ListEmptyComponent={<EmptyState icon={CalendarBlank} title={t.schedule.empty} />}
          refreshControl={<RefreshControl refreshing={schedule.isRefetching} onRefresh={() => void schedule.refetch()} tintColor={colors.accent} />}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  week: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: spacing.lg, marginBottom: spacing.md },
  day: { width: 46, paddingVertical: spacing.sm, alignItems: 'center', borderRadius: radius.md, gap: 2 },
  dayActive: { backgroundColor: colors.accent },
  dayName: { color: colors.textMuted, fontFamily: fonts.medium, fontSize: 14 },
  dayNumber: { color: colors.text, fontFamily: fonts.bold, fontSize: 20 },
  filters: { paddingHorizontal: spacing.xl, gap: spacing.sm, paddingBottom: spacing.md },
  row: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md },
  time: { width: 54, color: colors.textMuted, fontFamily: fonts.mono, fontSize: 14, paddingTop: spacing.lg },
  card: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    minHeight: 72,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  cardLive: { backgroundColor: '#4A1B1D', borderLeftWidth: 3, borderLeftColor: colors.accent, borderColor: '#5A2224' },
  cardPast: { opacity: 0.55 },
  cardTitle: { color: colors.text, fontFamily: fonts.bold, fontSize: 17 },
  cardMeta: { color: colors.textMuted, fontFamily: fonts.regular, fontSize: 14 },
  pastText: { color: colors.textMuted },
});
