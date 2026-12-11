import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput } from 'react-native';

import { useTrackRequest } from '@/api/hooks';
import { ApiError } from '@/api/client';
import { Sheet } from '@/components/Sheet';
import { AppText, Button } from '@/components/ui';
import { useT } from '@/i18n';
import { toast } from '@/stores/toast';
import { colors, fonts, radius, spacing } from '@/theme';

export default function RequestTrack() {
  const { showId, title } = useLocalSearchParams<{ showId: string; title?: string }>();
  const { t } = useT();
  const request = useTrackRequest();
  const [artist, setArtist] = useState('');
  const [song, setSong] = useState('');
  const [message, setMessage] = useState('');

  const submit = () =>
    request.mutate(
      { showId, artist: artist.trim(), title: song.trim(), message: message.trim() || undefined },
      {
        onSuccess: () => {
          toast(t.request.sent);
          router.back();
        },
        onError: (error) => toast(error instanceof ApiError && error.message ? error.message : t.common.somethingWrong),
      },
    );

  return (
    <Sheet title={t.request.title} subtitle={title}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <AppText variant="label">{t.request.artist}</AppText>
          <TextInput value={artist} onChangeText={setArtist} style={styles.input} maxLength={120} autoFocus accessibilityLabel={t.request.artist} />
          <AppText variant="label">{t.request.song}</AppText>
          <TextInput value={song} onChangeText={setSong} style={styles.input} maxLength={160} accessibilityLabel={t.request.song} />
          <AppText variant="label">{t.request.message}</AppText>
          <TextInput value={message} onChangeText={setMessage} style={[styles.input, { minHeight: 96, textAlignVertical: 'top', paddingTop: 14 }]} maxLength={280} multiline accessibilityLabel={t.request.message} />
          <Button label={t.request.send} loading={request.isPending} disabled={!showId || !artist.trim() || !song.trim()} onPress={submit} style={{ marginTop: spacing.md }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: spacing.xl, gap: spacing.sm, paddingBottom: spacing.xl },
  input: {
    backgroundColor: colors.background,
    borderRadius: radius.md,
    color: colors.text,
    fontFamily: fonts.regular,
    fontSize: 16,
    paddingHorizontal: spacing.lg,
    minHeight: 50,
    marginBottom: spacing.sm,
  },
});
