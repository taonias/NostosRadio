import * as AppleAuthentication from 'expo-apple-authentication';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { ApiError } from '@/api/client';
import { useAppConfig } from '@/api/hooks';
import { Envelope, GoogleLogo } from '@/components/icons';
import { Header, Screen } from '@/components/Screen';
import { AppText, Button } from '@/components/ui';
import { fmt, useT } from '@/i18n';
import {
  isAppleSignInAvailable,
  isGoogleSignInConfigured,
  signInWithApple,
  signInWithGoogle,
  startEmailSignIn,
  verifyEmailCode,
} from '@/services/account';
import { toast } from '@/stores/toast';
import { colors, fonts, radius, spacing, type } from '@/theme';

type Mode = 'options' | 'email' | 'code';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function SignIn() {
  const { t } = useT();
  const appConfig = useAppConfig();
  const [mode, setMode] = useState<Mode>('options');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [appleAvailable, setAppleAvailable] = useState(false);

  useEffect(() => {
    void isAppleSignInAvailable().then(setAppleAvailable);
  }, []);

  const auth = appConfig.data?.auth ?? { apple: true, google: false, email: true };
  const done = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)'));

  const run = async (key: string, action: () => Promise<boolean | void>) => {
    setBusy(key);
    setError(null);
    try {
      const result = await action();
      if (result !== false) done();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t.signIn.failed);
    } finally {
      setBusy(null);
    }
  };

  const sendCode = async () => {
    if (!EMAIL_PATTERN.test(email.trim())) {
      setError(t.signIn.invalidEmail);
      return;
    }
    setBusy('send');
    setError(null);
    try {
      await startEmailSignIn(email.trim());
      setMode('code');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t.signIn.failed);
    } finally {
      setBusy(null);
    }
  };

  const privacyUrl = appConfig.data?.station.privacyPolicyUrl;
  const termsUrl = appConfig.data?.station.termsUrl;

  return (
    <Screen edges={['top', 'bottom']}>
      <Header onBack={mode === 'options' ? done : () => setMode(mode === 'code' ? 'email' : 'options')} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Image source={require('../../assets/logo.png')} style={styles.logo} contentFit="contain" accessibilityLabel="Nostos 100.6" />

          {mode === 'options' ? (
            <>
              <Text style={[type.display, styles.title]} accessibilityRole="header">
                {t.signIn.title.toUpperCase()}
              </Text>
              <AppText style={styles.body}>{t.signIn.body}</AppText>
              <View style={styles.buttons}>
                {auth.apple && appleAvailable ? (
                  <AppleAuthentication.AppleAuthenticationButton
                    buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                    buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
                    cornerRadius={radius.pill}
                    style={styles.appleButton}
                    onPress={() => void run('apple', signInWithApple)}
                  />
                ) : null}
                {auth.google && isGoogleSignInConfigured() ? (
                  <Button label={t.signIn.google} icon={GoogleLogo} variant="outline" loading={busy === 'google'} onPress={() => void run('google', signInWithGoogle)} />
                ) : null}
                {auth.email ? <Button label={t.signIn.email} icon={Envelope} variant="outline" onPress={() => setMode('email')} /> : null}
              </View>
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <View style={styles.orRow}>
                <View style={styles.orLine} />
                <AppText variant="caption">{t.signIn.or}</AppText>
                <View style={styles.orLine} />
              </View>
              <Button label={t.signIn.guest} variant="ghost" onPress={done} />
              <Text style={styles.legal}>
                {t.signIn.legal.split(/(Terms|Privacy Policy|Όρους|Πολιτική Απορρήτου)/).map((part, i) => {
                  const url = part === t.signIn.terms ? termsUrl : part === t.signIn.privacy ? privacyUrl : null;
                  return url ? (
                    <Text key={i} style={styles.legalLink} onPress={() => void WebBrowser.openBrowserAsync(url)} accessibilityRole="link">
                      {part}
                    </Text>
                  ) : (
                    <Text key={i}>{part}</Text>
                  );
                })}
              </Text>
            </>
          ) : null}

          {mode === 'email' ? (
            <>
              <Text style={[type.displaySm, styles.title]} accessibilityRole="header">
                {t.signIn.emailTitle.toUpperCase()}
              </Text>
              <AppText style={styles.body}>{t.signIn.emailBody}</AppText>
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder={t.signIn.emailPlaceholder}
                placeholderTextColor={colors.textFaint}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                textContentType="emailAddress"
                autoFocus
                returnKeyType="send"
                onSubmitEditing={() => void sendCode()}
                style={styles.input}
                accessibilityLabel={t.signIn.emailTitle}
              />
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <Button label={t.signIn.sendCode} loading={busy === 'send'} onPress={() => void sendCode()} style={{ marginTop: spacing.lg }} />
            </>
          ) : null}

          {mode === 'code' ? (
            <>
              <Text style={[type.displaySm, styles.title]} accessibilityRole="header">
                {t.signIn.codeTitle.toUpperCase()}
              </Text>
              <AppText style={styles.body}>{fmt(t.signIn.codeBody, { email: email.trim() })}</AppText>
              <TextInput
                value={code}
                onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 8))}
                placeholder="••••••"
                placeholderTextColor={colors.textFaint}
                keyboardType="number-pad"
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                autoFocus
                style={[styles.input, styles.codeInput]}
                accessibilityLabel={t.signIn.codeTitle}
                onSubmitEditing={() => void run('verify', () => verifyEmailCode(email.trim(), code))}
              />
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <Button
                label={t.signIn.verify}
                loading={busy === 'verify'}
                disabled={code.length < 4}
                onPress={() => void run('verify', () => verifyEmailCode(email.trim(), code))}
                style={{ marginTop: spacing.lg }}
              />
              <Button
                label={t.signIn.resend}
                variant="ghost"
                onPress={async () => {
                  await sendCode();
                  toast(fmt(t.signIn.codeBody, { email: email.trim() }));
                }}
              />
            </>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.xl, paddingBottom: spacing.xxl, flexGrow: 1, justifyContent: 'center' },
  logo: { width: 104, height: 104 },
  title: { marginTop: spacing.xl },
  body: { color: colors.textMuted, fontSize: 17, lineHeight: 24, marginTop: spacing.md, marginBottom: spacing.xl },
  buttons: { gap: spacing.md },
  appleButton: { height: 56, width: '100%' },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginVertical: spacing.xl },
  orLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  legal: { color: colors.textMuted, fontFamily: fonts.regular, fontSize: 13, textAlign: 'center', marginTop: spacing.lg },
  legalLink: { color: colors.text, textDecorationLine: 'underline' },
  input: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    fontFamily: fonts.regular,
    fontSize: 17,
    paddingHorizontal: spacing.lg,
    minHeight: 56,
  },
  codeInput: { fontFamily: fonts.monoMedium, fontSize: 28, letterSpacing: 10, textAlign: 'center' },
  error: { color: colors.accentText, fontFamily: fonts.medium, fontSize: 14, marginTop: spacing.md },
});
