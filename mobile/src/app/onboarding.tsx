import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useGenres } from '@/api/hooks';
import { Bell } from '@/components/icons';
import { Screen } from '@/components/Screen';
import { AppText, Button, Chip, Loading } from '@/components/ui';
import { fmt, tagName, useT } from '@/i18n';
import { registerForPush } from '@/services/push';
import { useSettings } from '@/stores/settings';
import { colors, fonts, spacing, type } from '@/theme';

const STEPS = 3;

function Dots({ step }: { step: number }) {
  return (
    <View style={styles.dots} accessibilityElementsHidden>
      {Array.from({ length: STEPS }, (_, i) => (
        <View key={i} style={[styles.dot, i === step && styles.dotActive]} />
      ))}
    </View>
  );
}

export default function Onboarding() {
  const { t, lang } = useT();
  const genres = useGenres();
  const saved = useSettings((s) => s.favoriteGenres);
  const set = useSettings((s) => s.set);
  const [step, setStep] = useState(0);
  const [selected, setSelected] = useState<string[]>(saved);

  const finish = () => {
    set({ onboarded: true, favoriteGenres: selected });
    router.replace('/sign-in');
  };

  const toggle = (slug: string) => setSelected((s) => (s.includes(slug) ? s.filter((x) => x !== slug) : [...s, slug]));

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <AppText variant="caption">{fmt(t.onboarding.step, { n: step + 1, total: STEPS })}</AppText>
        <Pressable accessibilityRole="button" onPress={finish} hitSlop={12}>
          <Text style={styles.skip}>{t.onboarding.skip}</Text>
        </Pressable>
      </View>

      {step === 0 ? (
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={[type.display, styles.title]} accessibilityRole="header">
            {t.onboarding.genresTitle.toUpperCase()}
          </Text>
          <AppText style={styles.body}>{t.onboarding.genresBody}</AppText>
          {genres.isLoading ? (
            <Loading />
          ) : (
            <View style={styles.chips}>
              {(genres.data ?? []).map((tag) => (
                <Chip key={tag.slug} label={tagName(tag, lang)} selected={selected.includes(tag.slug)} onPress={() => toggle(tag.slug)} />
              ))}
            </View>
          )}
          <Dots step={step} />
        </ScrollView>
      ) : (
        <View style={[styles.content, { flex: 1, justifyContent: 'center' }]}>
          <View style={styles.bellCircle}>
            <Bell size={56} color={colors.accentText} weight="fill" />
          </View>
          <Text style={[type.display, styles.title, { textAlign: 'center' }]} accessibilityRole="header">
            {t.onboarding.notifyTitle.toUpperCase()}
          </Text>
          <AppText style={[styles.body, { textAlign: 'center' }]}>{t.onboarding.notifyBody}</AppText>
          <Dots step={step} />
        </View>
      )}

      <View style={styles.footer}>
        {step === 0 ? (
          <Button label={t.onboarding.continue} onPress={() => setStep(1)} />
        ) : (
          <>
            <Button
              label={t.onboarding.notifyAllow}
              onPress={async () => {
                await registerForPush(true);
                finish();
              }}
            />
            <Button label={t.onboarding.notifyLater} variant="ghost" onPress={finish} />
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: spacing.xl, paddingVertical: spacing.lg },
  skip: { color: colors.accentText, fontFamily: fonts.bold, fontSize: 16 },
  content: { paddingHorizontal: spacing.xl, paddingBottom: spacing.xl },
  title: { fontSize: 28, lineHeight: 38, marginTop: spacing.lg },
  body: { color: colors.textMuted, fontSize: 17, lineHeight: 24, marginTop: spacing.md, marginBottom: spacing.xl },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: spacing.xxl },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.surfaceRaised },
  dotActive: { width: 28, backgroundColor: colors.accent },
  bellCircle: {
    width: 128,
    height: 128,
    borderRadius: 64,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentSoft,
  },
  footer: { paddingHorizontal: spacing.xl, paddingBottom: spacing.lg, gap: spacing.sm },
});
