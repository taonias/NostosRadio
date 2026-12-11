import { useQueryClient } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useAppConfig, useMe } from '@/api/hooks';
import { Bell, ClockCounterClockwise, PencilSimple, Question, SignOut, SlidersHorizontal, User } from '@/components/icons';
import { PageTitle, Screen, useContentInset } from '@/components/Screen';
import { AppText, Avatar, Button, IconButton, LinkRow } from '@/components/ui';
import { fmt, useT } from '@/i18n';
import { initials } from '@/lib/format';
import { openUrl } from '@/lib/navigation';
import { signOut } from '@/services/account';
import { useCurrentUser } from '@/stores/auth';
import { useDownloads } from '@/stores/downloads';
import { colors, fonts, radius, spacing } from '@/theme';

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${value} ${label}`}>
      <Text style={styles.statValue}>{value}</Text>
      <AppText variant="caption">{label}</AppText>
    </View>
  );
}

export default function Profile() {
  const { t } = useT();
  const queryClient = useQueryClient();
  const user = useCurrentUser();
  const me = useMe();
  const appConfig = useAppConfig();
  const downloads = useDownloads((s) => Object.values(s.items).filter((d) => d.status === 'done').length);
  const bottom = useContentInset(true);
  const features = appConfig.data?.features;

  const roleLabel = me.data?.role === 'admin' ? t.profile.admin : me.data?.role === 'moderator' ? t.profile.moderator : t.profile.member;
  const name = me.data?.displayName ?? user?.displayName ?? '';
  const supportUrl = appConfig.data?.station.supportUrl ?? appConfig.data?.station.websiteUrl;

  const confirmSignOut = () =>
    Alert.alert(t.profile.signOutConfirm, undefined, [
      { text: t.common.cancel, style: 'cancel' },
      { text: t.profile.signOut, style: 'destructive', onPress: () => void signOut(queryClient) },
    ]);

  return (
    <Screen>
      <PageTitle title={t.profile.title} right={<IconButton icon={SlidersHorizontal} label={t.profile.settings} variant="surface" onPress={() => router.push('/settings')} />} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingBottom: bottom }}>
        {user ? (
          <>
            <View style={styles.identity}>
              <Avatar initials={initials(name)} size={100} />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.name} numberOfLines={1}>
                  {name}
                </Text>
                {me.data ? <AppText variant="caption" style={{ fontSize: 15 }}>{fmt(t.profile.listenerSince, { year: new Date(me.data.createdAt).getFullYear() })}</AppText> : null}
                <View style={styles.roleBadge}>
                  <Text style={styles.roleText}>{roleLabel}</Text>
                </View>
              </View>
            </View>
            <View style={styles.stats}>
              <Stat value={fmt(t.profile.hoursShort, { n: Math.round((me.data?.stats.minutesListened ?? 0) / 60) })} label={t.profile.listened} />
              <Stat value={String(me.data?.stats.following ?? 0)} label={t.profile.shows} />
              <Stat value={String(downloads)} label={t.profile.downloads} />
            </View>
          </>
        ) : (
          <View style={styles.guest}>
            <Avatar initials="" size={72} style={{ backgroundColor: colors.surfaceRaised }} />
            <AppText variant="heading">{t.profile.guestTitle}</AppText>
            <AppText style={{ color: colors.textMuted }}>{t.profile.guestBody}</AppText>
            <Button label={t.common.signIn} onPress={() => router.push('/sign-in')} style={{ alignSelf: 'stretch', marginTop: spacing.sm }} />
          </View>
        )}

        {features?.competitions || features?.events ? (
          <LinearGradient colors={['#5A1A1D', colors.surface]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.promo}>
            <AppText variant="heading">{t.profile.competitionsTitle}</AppText>
            <AppText variant="caption" style={{ fontSize: 15 }}>
              {t.profile.competitionsBody}
            </AppText>
            <Button label={t.profile.viewCompetitions} onPress={() => router.push('/competitions')} style={{ marginTop: spacing.md }} />
          </LinearGradient>
        ) : null}

        <View style={{ marginTop: spacing.md }}>
          <LinkRow icon={ClockCounterClockwise} title={t.profile.history} onPress={() => router.push('/history')} />
          <LinkRow icon={Bell} title={t.profile.notifications} onPress={() => router.push('/notifications')} />
          {user ? <LinkRow icon={PencilSimple} title={t.profile.editProfile} onPress={() => router.push('/edit-profile')} /> : null}
          <LinkRow icon={User} title={t.profile.settings} onPress={() => router.push('/settings')} />
          <LinkRow icon={Question} title={t.profile.help} onPress={() => openUrl(supportUrl)} />
          {user ? <LinkRow icon={SignOut} title={t.profile.signOut} danger onPress={confirmSignOut} /> : null}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.xl, marginTop: spacing.sm },
  name: { color: colors.text, fontFamily: fonts.bold, fontSize: 24 },
  roleBadge: { alignSelf: 'flex-start', backgroundColor: colors.accent, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 3 },
  roleText: { color: colors.text, fontFamily: fonts.medium, fontSize: 13 },
  stats: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radius.lg, paddingVertical: spacing.lg, marginTop: spacing.xl },
  stat: { flex: 1, alignItems: 'center', gap: 4 },
  statValue: { color: colors.text, fontFamily: fonts.bold, fontSize: 24 },
  guest: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.xl, gap: spacing.sm, alignItems: 'flex-start' },
  promo: { borderRadius: radius.lg, padding: spacing.xl, marginTop: spacing.lg, gap: spacing.xs, borderWidth: 1, borderColor: '#4A2426' },
});
