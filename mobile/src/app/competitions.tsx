import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, StyleSheet, Text, TextInput, View } from 'react-native';

import { useCompetitions, useEnterCompetition, useEvents } from '@/api/hooks';
import type { Competition, StationEvent } from '@/api/types';
import { Artwork } from '@/components/Artwork';
import { CheckCircle, Ticket, Trophy } from '@/components/icons';
import { Header, Screen, useContentInset } from '@/components/Screen';
import { EmptyState, ErrorState } from '@/components/states';
import { AppText, Button, Card, Loading, Segmented } from '@/components/ui';
import { fmt, useT } from '@/i18n';
import { formatDate, formatLongDate, formatTime } from '@/lib/format';
import { openUrl } from '@/lib/navigation';
import { useNow } from '@/lib/useNow';
import { useIsSignedIn } from '@/stores/auth';
import { toast } from '@/stores/toast';
import { colors, fonts, radius, spacing } from '@/theme';

type Tab = 'competitions' | 'events';

function CompetitionCard({ competition }: { competition: Competition }) {
  const { t, locale } = useT();
  const signedIn = useIsSignedIn();
  const enter = useEnterCompetition();
  const [answer, setAnswer] = useState('');
  const now = useNow(60_000);
  const open = competition.isActive && (!competition.endsAt || Date.parse(competition.endsAt) > now);

  const submit = () => {
    if (!signedIn) return router.push('/sign-in');
    enter.mutate(
      { id: competition.id, answer: answer.trim() || undefined },
      { onSuccess: () => toast(t.competitions.entered), onError: () => toast(t.common.somethingWrong) },
    );
  };

  return (
    <Card style={styles.card}>
      <Artwork uri={competition.imageUrl} seed={competition.slug} radius={radius.md} style={{ aspectRatio: 1.8 }} />
      <Text style={styles.title}>{competition.title}</Text>
      <AppText variant="caption" style={{ color: open ? colors.accentText : colors.textMuted }}>
        {open ? (competition.endsAt ? fmt(t.competitions.closes, { date: formatDate(competition.endsAt, locale) }) : '') : t.competitions.closed}
      </AppText>
      {competition.description ? <AppText style={{ color: colors.textMuted, lineHeight: 21 }}>{competition.description}</AppText> : null}
      {competition.hasEntered ? (
        <View style={styles.entered}>
          <CheckCircle size={22} color={colors.success} weight="fill" />
          <AppText variant="bodyStrong">{t.competitions.entered}</AppText>
        </View>
      ) : open ? (
        <View style={{ gap: spacing.sm }}>
          {competition.question ? (
            <>
              <AppText variant="bodyStrong">{competition.question}</AppText>
              <TextInput
                value={answer}
                onChangeText={setAnswer}
                placeholder={t.competitions.answer}
                placeholderTextColor={colors.textFaint}
                style={styles.input}
                maxLength={500}
              />
            </>
          ) : null}
          <Button
            label={competition.question ? t.competitions.submit : t.competitions.enter}
            loading={enter.isPending}
            disabled={Boolean(competition.question) && !answer.trim()}
            onPress={submit}
          />
        </View>
      ) : null}
      {competition.url ? <Button label={t.competitions.details} variant="ghost" compact onPress={() => openUrl(competition.url)} /> : null}
    </Card>
  );
}

function EventCard({ event }: { event: StationEvent }) {
  const { t, locale } = useT();
  return (
    <Card style={styles.card}>
      <Artwork uri={event.imageUrl} seed={event.slug} radius={radius.md} style={{ aspectRatio: 1.8 }} />
      {event.startsAt ? (
        <Text style={styles.date}>
          {formatLongDate(event.startsAt, locale).toUpperCase()} · {formatTime(event.startsAt, locale)}
        </Text>
      ) : null}
      <Text style={styles.title}>{event.title}</Text>
      {event.venue || event.city ? <AppText variant="caption" style={{ fontSize: 15 }}>{[event.venue, event.city].filter(Boolean).join(', ')}</AppText> : null}
      {event.description ? <AppText style={{ color: colors.textMuted, lineHeight: 21 }}>{event.description}</AppText> : null}
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        {event.ticketUrl ? <Button label={t.competitions.tickets} icon={Ticket} style={{ flex: 1 }} onPress={() => openUrl(event.ticketUrl)} /> : null}
        {event.url ? <Button label={t.competitions.details} variant="outline" style={{ flex: 1 }} onPress={() => openUrl(event.url)} /> : null}
      </View>
    </Card>
  );
}

export default function Competitions() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const { t } = useT();
  const [tab, setTab] = useState<Tab>(params.tab === 'events' ? 'events' : 'competitions');
  const competitions = useCompetitions();
  const events = useEvents();
  const bottom = useContentInset();
  const query = tab === 'competitions' ? competitions : events;

  return (
    <Screen>
      <Header title={t.profile.competitionsTitle} />
      <Segmented
        style={{ marginHorizontal: spacing.xl, marginBottom: spacing.md }}
        value={tab}
        onChange={setTab}
        options={[
          { value: 'competitions', label: t.competitions.title },
          { value: 'events', label: t.competitions.events },
        ]}
      />
      {query.isLoading ? (
        <Loading />
      ) : query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : tab === 'competitions' ? (
        <FlatList
          data={competitions.data ?? []}
          keyExtractor={(c) => c.id}
          contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingBottom: bottom, gap: spacing.lg }}
          ListEmptyComponent={<EmptyState icon={Trophy} title={t.competitions.title} body={t.competitions.noCompetitions} />}
          renderItem={({ item }) => <CompetitionCard competition={item} />}
        />
      ) : (
        <FlatList
          data={events.data ?? []}
          keyExtractor={(e) => e.id}
          contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingBottom: bottom, gap: spacing.lg }}
          ListEmptyComponent={<EmptyState icon={Ticket} title={t.competitions.events} body={t.competitions.noEvents} />}
          renderItem={({ item }) => <EventCard event={item} />}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  title: { color: colors.text, fontFamily: fonts.bold, fontSize: 19, marginTop: spacing.xs },
  date: { color: colors.accentText, fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1, marginTop: spacing.sm },
  entered: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  input: {
    backgroundColor: colors.background,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    fontFamily: fonts.regular,
    fontSize: 16,
    paddingHorizontal: spacing.lg,
    minHeight: 48,
  },
});
