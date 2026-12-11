import NetInfo, { useNetInfo } from '@react-native-community/netinfo';
import { router } from 'expo-router';
import type { ComponentType } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';

import { retryStream } from '@/audio/engine';
import { usePlayer } from '@/audio/store';
import { useT } from '@/i18n';
import { useNow } from '@/lib/useNow';
import { useToast } from '@/stores/toast';
import { colors, fonts, radius, spacing } from '@/theme';

import { Info, WifiSlash, type IconProps } from './icons';
import { AppText, Button } from './ui';

export function EmptyState({ icon: Icon, title, body, action, onAction }: { icon: ComponentType<IconProps>; title: string; body?: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Icon size={40} color={colors.accentText} />
      </View>
      <AppText variant="heading" style={{ textAlign: 'center' }}>
        {title}
      </AppText>
      {body ? (
        <AppText variant="body" style={{ color: colors.textMuted, textAlign: 'center' }}>
          {body}
        </AppText>
      ) : null}
      {action && onAction ? <Button label={action} onPress={onAction} style={{ marginTop: spacing.md, paddingHorizontal: spacing.xxl }} /> : null}
    </View>
  );
}

export function ErrorState({ onRetry }: { onRetry?: () => void }) {
  const { t } = useT();
  return <EmptyState icon={Info} title={t.common.somethingWrong} body={t.common.tryAgain} action={onRetry ? t.common.retry : undefined} onAction={onRetry} />;
}

export function SignInPrompt({ icon, body }: { icon: ComponentType<IconProps>; body?: string }) {
  const { t } = useT();
  return <EmptyState icon={icon} title={t.common.signInRequired} body={body ?? t.common.signInRequiredBody} action={t.common.signIn} onAction={() => router.push('/sign-in')} />;
}

export function OfflineBanner() {
  const { t } = useT();
  const net = useNetInfo();
  if (net.isConnected !== false) return null;
  return (
    <View style={styles.offline} accessibilityRole="alert">
      <WifiSlash size={26} color={colors.text} />
      <View style={{ flex: 1 }}>
        <Text style={styles.offlineTitle}>{t.offline.title}</Text>
        <Text style={styles.offlineBody}>{t.offline.body}</Text>
      </View>
      <Pressable accessibilityRole="button" onPress={() => void NetInfo.refresh()} hitSlop={10}>
        <Text style={styles.offlineRetry}>{t.common.retry}</Text>
      </Pressable>
    </View>
  );
}

function useCountdown(target: number | null): number {
  const now = useNow(500, Boolean(target));
  return target ? Math.max(0, Math.ceil((target - now) / 1000)) : 0;
}

/** "Stream interrupted · Reconnecting in 5s" banner shown above the mini player. */
export function StreamErrorBanner() {
  const { t } = useT();
  const error = usePlayer((s) => s.error);
  const reconnectAt = usePlayer((s) => s.reconnectAt);
  const seconds = useCountdown(reconnectAt);
  if (!error || !reconnectAt) return null;
  return (
    <Animated.View entering={FadeInDown} exiting={FadeOutDown} style={styles.streamError} accessibilityRole="alert">
      <Info size={24} color={colors.text} />
      <View style={{ flex: 1 }}>
        <Text style={styles.offlineTitle}>{t.stream.interrupted}</Text>
        <Text style={styles.streamErrorBody}>{seconds > 0 ? `${t.stream.reconnecting} ${seconds}s` : t.stream.reconnecting}</Text>
      </View>
      <Button label={t.stream.retryNow} compact onPress={retryStream} />
    </Animated.View>
  );
}

export function ToastHost({ bottom }: { bottom: number }) {
  const current = useToast((s) => s.toast);
  const hide = useToast((s) => s.hide);
  if (!current) return null;
  return (
    <Animated.View key={current.id} entering={FadeInDown} exiting={FadeOutDown} style={[styles.toast, { bottom }]} accessibilityLiveRegion="polite">
      <Text style={styles.toastText}>{current.message}</Text>
      {current.actionLabel ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            current.onAction?.();
            hide();
          }}
        >
          <Text style={styles.offlineRetry}>{current.actionLabel}</Text>
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', paddingHorizontal: spacing.xxl, paddingVertical: spacing.xxl * 1.5, gap: spacing.md },
  emptyIcon: {
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  offline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.xl,
    marginBottom: spacing.md,
    padding: spacing.lg,
    backgroundColor: colors.warningSurface,
    borderColor: '#7A5A0A',
    borderWidth: 1,
    borderRadius: radius.lg,
  },
  offlineTitle: { color: colors.text, fontFamily: fonts.bold, fontSize: 15 },
  offlineBody: { color: '#F5D27A', fontFamily: fonts.regular, fontSize: 13 },
  offlineRetry: { color: colors.warning, fontFamily: fonts.bold, fontSize: 15 },
  streamError: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    padding: spacing.md,
    paddingLeft: spacing.lg,
    backgroundColor: '#3A1517',
    borderColor: colors.accentDeep,
    borderWidth: 1,
    borderRadius: radius.lg,
  },
  streamErrorBody: { color: colors.textMuted, fontFamily: fonts.regular, fontSize: 13 },
  toast: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  toastText: { flex: 1, color: colors.text, fontFamily: fonts.medium, fontSize: 14 },
});
