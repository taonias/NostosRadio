import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { useGenres, useMe, useUpdateMe } from '@/api/hooks';
import type { Me } from '@/api/types';
import { Header, Screen, useContentInset } from '@/components/Screen';
import { ErrorState } from '@/components/states';
import { AppText, Avatar, Button, Chip, Loading } from '@/components/ui';
import { tagName, useT } from '@/i18n';
import { initials } from '@/lib/format';
import { useAuth } from '@/stores/auth';
import { useSettings } from '@/stores/settings';
import { toast } from '@/stores/toast';
import { colors, fonts, radius, spacing } from '@/theme';

function ProfileForm({ me }: { me: Me }) {
  const { t, lang } = useT();
  const genres = useGenres();
  const update = useUpdateMe();
  const bottom = useContentInset();
  const [name, setName] = useState(me.displayName);
  const [favorites, setFavorites] = useState<string[]>(me.favoriteGenres);

  const toggle = (slug: string) => setFavorites((f) => (f.includes(slug) ? f.filter((s) => s !== slug) : [...f, slug]));

  const save = () =>
    update.mutate(
      { displayName: name.trim(), favoriteGenres: favorites },
      {
        onSuccess: (updated) => {
          useAuth.getState().updateUser({ displayName: updated.displayName });
          useSettings.getState().set({ favoriteGenres: updated.favoriteGenres });
          router.back();
        },
        onError: () => toast(t.common.somethingWrong),
      },
    );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingBottom: bottom }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', marginVertical: spacing.lg }}>
          <Avatar initials={initials(name)} size={96} />
        </View>
        <AppText variant="label">{t.profile.displayName}</AppText>
        <TextInput value={name} onChangeText={setName} maxLength={40} style={styles.input} placeholderTextColor={colors.textFaint} accessibilityLabel={t.profile.displayName} />
        <AppText variant="label" style={{ marginTop: spacing.xl }}>
          {t.profile.favoriteGenres}
        </AppText>
        <View style={styles.chips}>
          {(genres.data ?? []).map((g) => (
            <Chip key={g.slug} label={tagName(g, lang)} selected={favorites.includes(g.slug)} onPress={() => toggle(g.slug)} />
          ))}
        </View>
        <Button label={t.common.save} loading={update.isPending} disabled={name.trim().length < 2} onPress={save} style={{ marginTop: spacing.xxl }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export default function EditProfile() {
  const { t } = useT();
  const me = useMe();
  return (
    <Screen>
      <Header title={t.profile.editProfile} />
      {me.isLoading ? <Loading /> : me.data ? <ProfileForm me={me.data} /> : <ErrorState onRetry={() => void me.refetch()} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    marginTop: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    color: colors.text,
    fontFamily: fonts.regular,
    fontSize: 17,
    paddingHorizontal: spacing.lg,
    minHeight: 52,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
});
