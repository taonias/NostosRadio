import { Image } from 'expo-image';
import * as Linking from 'expo-linking';
import { Platform, StyleSheet, View } from 'react-native';

import type { AppConfig } from '@/api/types';
import { config } from '@/config';
import { useT } from '@/i18n';
import { colors, spacing } from '@/theme';

import { AppText, Button } from './ui';

function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function isUpdateRequired(appConfig: AppConfig): boolean {
  const minimum = Platform.OS === 'ios' ? appConfig.app.minimumVersion.ios : appConfig.app.minimumVersion.android;
  return Boolean(minimum) && compareVersions(config.appVersion, minimum) < 0;
}

export function UpdateRequired({ config: appConfig }: { config: AppConfig }) {
  const { t } = useT();
  const storeUrl = Platform.OS === 'ios' ? appConfig.app.appStoreUrl : appConfig.app.playStoreUrl;
  return (
    <View style={styles.container}>
      <Image source={require('../../assets/logo.png')} style={styles.logo} contentFit="contain" />
      <AppText variant="displaySm" style={{ textAlign: 'center' }}>
        {t.update.title.toUpperCase()}
      </AppText>
      <AppText style={{ color: colors.textMuted, textAlign: 'center' }}>{t.update.body}</AppText>
      {storeUrl ? <Button label={t.update.cta} onPress={() => void Linking.openURL(storeUrl)} style={{ alignSelf: 'stretch' }} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', padding: spacing.xxl, gap: spacing.lg },
  logo: { width: 120, height: 120, marginBottom: spacing.lg },
});
