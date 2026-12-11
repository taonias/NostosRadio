import { useQueryClient } from '@tanstack/react-query';
import { File, Paths } from 'expo-file-system';
import { router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Alert, Linking, ScrollView, StyleSheet, View } from 'react-native';

import { api } from '@/api/client';
import { useAppConfig, useUpdateMe } from '@/api/hooks';
import { CarProfile, DownloadSimple, Envelope, Globe, Info, Trash } from '@/components/icons';
import { Header, Screen, useContentInset } from '@/components/Screen';
import { AppText, Card, LinkRow, Segmented, ToggleRow } from '@/components/ui';
import { config } from '@/config';
import { fmt, useT } from '@/i18n';
import { openUrl } from '@/lib/navigation';
import { deleteAccount } from '@/services/account';
import { useIsSignedIn } from '@/stores/auth';
import { useSettings, type Language, type StreamQuality } from '@/stores/settings';
import { toast } from '@/stores/toast';
import { colors, spacing } from '@/theme';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <AppText variant="label" style={{ marginBottom: spacing.xs }}>
        {title}
      </AppText>
      {children}
    </View>
  );
}

export default function Settings() {
  const { t, lang } = useT();
  const queryClient = useQueryClient();
  const signedIn = useIsSignedIn();
  const appConfig = useAppConfig();
  const updateMe = useUpdateMe();
  const settings = useSettings();
  const [exporting, setExporting] = useState(false);
  const bottom = useContentInset();
  const station = appConfig.data?.station;

  const setLanguage = (language: Language) => {
    settings.set({ language });
    if (signedIn) updateMe.mutate({ language });
  };

  const exportData = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const data = await api<unknown>('/api/me/export');
      const file = new File(Paths.cache, 'nostos-my-data.json');
      if (file.exists) file.delete();
      file.create();
      file.write(JSON.stringify(data, null, 2));
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: t.settings.exportData, UTI: 'public.json' });
      else toast(t.settings.exportReady);
    } catch {
      toast(t.common.somethingWrong);
    } finally {
      setExporting(false);
    }
  };

  const confirmDelete = () =>
    Alert.alert(t.settings.deleteConfirmTitle, t.settings.deleteConfirmBody, [
      { text: t.common.cancel, style: 'cancel' },
      {
        text: t.settings.deleteAccount,
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteAccount(queryClient);
            toast(t.settings.deleted);
            router.replace('/(tabs)');
          } catch {
            toast(t.common.somethingWrong);
          }
        },
      },
    ]);

  return (
    <Screen>
      <Header title={t.settings.title} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingBottom: bottom }}>
        <Section title={t.settings.playback}>
          <View style={styles.qualityRow}>
            <View style={{ flex: 1 }}>
              <AppText variant="bodyStrong">{t.settings.quality}</AppText>
              <AppText variant="caption">{t.settings.qualityBody}</AppText>
            </View>
          </View>
          <Segmented<StreamQuality>
            value={settings.streamQuality}
            onChange={(streamQuality) => settings.set({ streamQuality })}
            options={[
              { value: 'auto', label: t.settings.auto },
              { value: 'standard', label: t.settings.standard },
              { value: 'high', label: t.settings.high },
            ]}
            style={{ marginBottom: spacing.sm }}
          />
          <ToggleRow title={t.settings.autoplay} value={settings.autoplay} onValueChange={(autoplay) => settings.set({ autoplay })} />
        </Section>

        <Section title={t.settings.data}>
          <ToggleRow title={t.settings.dataSaver} subtitle={t.settings.dataSaverBody} value={settings.dataSaver} onValueChange={(dataSaver) => settings.set({ dataSaver })} />
          <ToggleRow title={t.downloads.wifiOnly} subtitle={t.downloads.wifiOnlyBody} value={settings.downloadWifiOnly} onValueChange={(downloadWifiOnly) => settings.set({ downloadWifiOnly })} />
          <LinkRow icon={DownloadSimple} title={t.downloads.title} onPress={() => router.push('/downloads')} />
        </Section>

        <Section title={t.settings.language}>
          <Segmented<Language>
            value={lang}
            onChange={setLanguage}
            options={[
              { value: 'el', label: 'Ελληνικά' },
              { value: 'en', label: 'English' },
            ]}
          />
        </Section>

        <Section title={t.settings.accessibility}>
          <ToggleRow title={t.settings.reduceMotion} subtitle={t.settings.reduceMotionBody} value={settings.reduceMotion} onValueChange={(reduceMotion) => settings.set({ reduceMotion })} />
          <ToggleRow title={t.settings.haptics} value={settings.haptics} onValueChange={(haptics) => settings.set({ haptics })} />
        </Section>

        <Section title={t.settings.carDevices}>
          <Card style={styles.car}>
            <CarProfile size={28} color={colors.accentText} />
            <AppText variant="caption" style={{ flex: 1, fontSize: 14 }}>
              {t.settings.carBody}
            </AppText>
          </Card>
        </Section>

        {signedIn ? (
          <Section title={t.settings.account}>
            <LinkRow icon={DownloadSimple} title={t.settings.exportData} onPress={() => void exportData()} value={exporting ? t.common.loading : undefined} />
            <LinkRow icon={Trash} title={t.settings.deleteAccount} danger onPress={confirmDelete} />
          </Section>
        ) : null}

        <Section title={t.settings.about}>
          {station?.privacyPolicyUrl ? <LinkRow icon={Info} title={t.settings.privacy} onPress={() => openUrl(station.privacyPolicyUrl)} /> : null}
          {station?.termsUrl ? <LinkRow icon={Info} title={t.settings.terms} onPress={() => openUrl(station.termsUrl)} /> : null}
          {station?.contactEmail ? <LinkRow icon={Envelope} title={t.settings.contact} onPress={() => void Linking.openURL(`mailto:${station.contactEmail}`)} /> : null}
          <LinkRow icon={Globe} title={station?.websiteUrl.replace(/^https?:\/\//, '').replace(/\/$/, '') ?? t.settings.website} onPress={() => openUrl(station?.websiteUrl ?? 'https://nostosradio.gr')} />
          <AppText variant="caption" style={{ textAlign: 'center', marginTop: spacing.xl }}>
            {station ? `${station.name} ${station.frequency} · ${station.city}` : ''}
            {'\n'}
            {fmt(t.settings.version, { v: config.appVersion })}
          </AppText>
        </Section>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: spacing.xl },
  qualityRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm },
  car: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
