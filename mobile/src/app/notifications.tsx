import { useFocusEffect } from 'expo-router';
import { useCallback, useState, type ComponentType } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useInbox, useMarkRead, useMe, useUpdatePreferences } from '@/api/hooks';
import type { InboxItem, NotificationCategory, NotificationPreferences } from '@/api/types';
import { Bell, Broadcast, CalendarBlank, Info, MusicNote, Trophy, type IconProps } from '@/components/icons';
import { Header, Screen, useContentInset } from '@/components/Screen';
import { EmptyState, SignInPrompt } from '@/components/states';
import { AppText, Button, Chip, Loading, ToggleRow } from '@/components/ui';
import { useT } from '@/i18n';
import { relativeTime, stationDateKey } from '@/lib/format';
import { notificationPermission, openDeepLink, registerForPush } from '@/services/push';
import { useIsSignedIn } from '@/stores/auth';
import { colors, fonts, radius, spacing } from '@/theme';

type Filter = 'all' | 'live' | 'reminders';

const icons: Record<NotificationCategory, ComponentType<IconProps>> = {
  liveNow: Broadcast,
  reminder: CalendarBlank,
  newEpisode: MusicNote,
  competition: Trophy,
  stationNews: Info,
};

function InboxRow({ item, onPress }: { item: InboxItem; onPress: () => void }) {
  const { t, locale } = useT();
  const Icon = icons[item.category] ?? Bell;
  return (
    <Pressable style={styles.row} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${item.title}. ${item.body}`}>
      <View style={[styles.icon, item.category === 'liveNow' && { backgroundColor: colors.accent }]}>
        <Icon size={22} color={colors.text} weight={item.category === 'liveNow' ? 'fill' : 'regular'} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.title} numberOfLines={2}>
          {item.title}
        </Text>
        <AppText variant="caption" numberOfLines={3} style={{ fontSize: 14 }}>
          {item.body}
        </AppText>
        <AppText variant="caption">{relativeTime(item.createdAt, t, locale)}</AppText>
      </View>
      {!item.isRead ? <View style={styles.unread} /> : null}
    </Pressable>
  );
}

export default function Notifications() {
  const { t } = useT();
  const signedIn = useIsSignedIn();
  const inbox = useInbox();
  const me = useMe();
  const markRead = useMarkRead();
  const updatePrefs = useUpdatePreferences();
  const [filter, setFilter] = useState<Filter>('all');
  const [permission, setPermission] = useState<string | null>(null);
  const bottom = useContentInset();

  useFocusEffect(
    useCallback(() => {
      void notificationPermission().then(setPermission);
    }, []),
  );

  if (!signedIn) {
    return (
      <Screen>
        <Header title={t.alerts.title} />
        <SignInPrompt icon={Bell} body={t.alerts.signInBody} />
      </Screen>
    );
  }

  const today = stationDateKey();
  const items = (inbox.data ?? []).filter((i) =>
    filter === 'all' ? true : filter === 'live' ? i.category === 'liveNow' : i.category === 'reminder',
  );
  const todays = items.filter((i) => stationDateKey(new Date(i.createdAt)) === today);
  const earlier = items.filter((i) => stationDateKey(new Date(i.createdAt)) !== today);
  const prefs = me.data?.notifications;
  const setPref = (key: keyof NotificationPreferences, value: boolean) => prefs && updatePrefs.mutate({ ...prefs, [key]: value });

  const open = (item: InboxItem) => {
    if (!item.isRead) markRead.mutate([item.id]);
    openDeepLink(item.deepLink);
  };

  return (
    <Screen>
      <Header
        title={t.alerts.title}
        right={inbox.data?.some((i) => !i.isRead) ? <Button label={t.alerts.markAll} variant="ghost" compact onPress={() => markRead.mutate(undefined)} /> : null}
      />
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingBottom: bottom }}
        refreshControl={<RefreshControl refreshing={inbox.isRefetching} onRefresh={() => void inbox.refetch()} tintColor={colors.accent} />}
      >
        {permission && permission !== 'granted' ? (
          <View style={styles.permission}>
            <AppText style={{ flex: 1 }}>{t.alerts.permissionOff}</AppText>
            <Button
              label={t.alerts.openSettings}
              compact
              onPress={async () => {
                const granted = permission === 'undetermined' && (await registerForPush(true));
                if (granted) setPermission('granted');
                else void Linking.openSettings();
              }}
            />
          </View>
        ) : null}

        <View style={styles.filters}>
          {(['all', 'live', 'reminders'] as Filter[]).map((f) => (
            <Chip key={f} label={f === 'all' ? t.common.all : t.alerts[f]} selected={filter === f} onPress={() => setFilter(f)} />
          ))}
        </View>

        {inbox.isLoading ? (
          <Loading />
        ) : !items.length ? (
          <EmptyState icon={Bell} title={t.alerts.empty} />
        ) : (
          <>
            {todays.length ? (
              <>
                <Text style={styles.group}>{t.alerts.today.toUpperCase()}</Text>
                {todays.map((item) => (
                  <InboxRow key={item.id} item={item} onPress={() => open(item)} />
                ))}
              </>
            ) : null}
            {earlier.length ? (
              <>
                <Text style={styles.group}>{t.alerts.earlier.toUpperCase()}</Text>
                {earlier.map((item) => (
                  <InboxRow key={item.id} item={item} onPress={() => open(item)} />
                ))}
              </>
            ) : null}
          </>
        )}

        {prefs ? (
          <View style={{ marginTop: spacing.xxl }}>
            <AppText variant="heading">{t.alerts.settings}</AppText>
            <ToggleRow title={t.alerts.liveNow} subtitle={t.alerts.liveNowBody} value={prefs.liveNow} onValueChange={(v) => setPref('liveNow', v)} />
            <ToggleRow title={t.alerts.reminderPref} subtitle={t.alerts.reminderPrefBody} value={prefs.reminders} onValueChange={(v) => setPref('reminders', v)} />
            <ToggleRow title={t.alerts.newEpisodes} subtitle={t.alerts.newEpisodesBody} value={prefs.newEpisodes} onValueChange={(v) => setPref('newEpisodes', v)} />
            <ToggleRow title={t.alerts.competitions} subtitle={t.alerts.competitionsBody} value={prefs.competitions} onValueChange={(v) => setPref('competitions', v)} />
            <ToggleRow title={t.alerts.stationNews} subtitle={t.alerts.stationNewsBody} value={prefs.stationNews} onValueChange={(v) => setPref('stationNews', v)} />
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  permission: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.warningSurface,
    borderWidth: 1,
    borderColor: '#7A5A0A',
    marginBottom: spacing.md,
  },
  filters: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  group: { color: colors.textMuted, fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1.2, marginTop: spacing.lg, marginBottom: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, paddingVertical: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider },
  icon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontFamily: fonts.bold, fontSize: 15 },
  unread: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent, marginTop: 6 },
});
