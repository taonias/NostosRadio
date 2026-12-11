import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { useT } from '@/i18n';
import { colors, fonts, radius, spacing } from '@/theme';

import { AppText, Button } from './ui';

type Props = { visible: boolean; title: string; placeholder?: string; initialValue?: string; onSubmit: (value: string) => void; onClose: () => void };

/** Cross-platform single-field prompt (Alert.prompt is iOS-only). */
export function TextPrompt({ visible, onClose, ...rest }: Props) {
  const { t } = useT();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t.common.cancel} />
        {visible ? <PromptCard onClose={onClose} {...rest} /> : null}
      </KeyboardAvoidingView>
    </Modal>
  );
}

function PromptCard({ title, placeholder, initialValue = '', onSubmit, onClose }: Omit<Props, 'visible'>) {
  const { t } = useT();
  const [value, setValue] = useState(initialValue);
  const trimmed = value.trim();
  return (
    <View style={styles.card}>
      <AppText variant="heading">{title}</AppText>
      <TextInput
        value={value}
        onChangeText={setValue}
        placeholder={placeholder}
        placeholderTextColor={colors.textFaint}
        autoFocus
        maxLength={80}
        style={styles.input}
        returnKeyType="done"
        onSubmitEditing={() => trimmed && onSubmit(trimmed)}
      />
      <View style={styles.actions}>
        <Button label={t.common.cancel} variant="outline" compact onPress={onClose} style={{ flex: 1 }} />
        <Button label={t.common.save} compact disabled={!trimmed} onPress={() => onSubmit(trimmed)} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', padding: spacing.xl },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.xl, gap: spacing.lg },
  input: {
    backgroundColor: colors.background,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    fontFamily: fonts.regular,
    fontSize: 16,
    paddingHorizontal: spacing.lg,
    minHeight: 50,
  },
  actions: { flexDirection: 'row', gap: spacing.md },
});
