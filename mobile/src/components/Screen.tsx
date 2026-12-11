import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/i18n';
import { usePlayer } from '@/audio/store';
import { colors, fonts, MINI_PLAYER_HEIGHT, spacing, type } from '@/theme';

import { CaretDown, CaretLeft } from './icons';
import { IconButton } from './ui';

export function Screen({ children, style, edges = ['top'] }: { children?: ReactNode; style?: StyleProp<ViewStyle>; edges?: ('top' | 'bottom')[] }) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.screen,
        { paddingTop: edges.includes('top') ? insets.top : 0, paddingBottom: edges.includes('bottom') ? insets.bottom : 0 },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/**
 * Bottom padding for scroll content. Tab screens sit above the tab bar (which already contains the
 * mini player); stack screens get room for the floating mini player.
 */
export function useContentInset(hasTabBar = false): number {
  const insets = useSafeAreaInsets();
  const hasPlayer = usePlayer((s) => s.current !== null);
  if (hasTabBar) return spacing.xl;
  return insets.bottom + spacing.xl + (hasPlayer ? MINI_PLAYER_HEIGHT + spacing.md : 0);
}

type HeaderProps = {
  title?: string;
  eyebrow?: string;
  right?: ReactNode;
  modal?: boolean;
  onBack?: () => void;
};

export function Header({ title, eyebrow, right, modal, onBack }: HeaderProps) {
  const { t } = useT();
  return (
    <View style={styles.header}>
      <IconButton
        icon={modal ? CaretDown : CaretLeft}
        label={modal ? t.common.close : t.common.back}
        size={26}
        onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))}
      />
      <View style={styles.headerTitle}>
        {eyebrow ? (
          <Text style={styles.eyebrow} numberOfLines={1}>
            {eyebrow.toUpperCase()}
          </Text>
        ) : null}
        {title ? (
          <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
            {title}
          </Text>
        ) : null}
      </View>
      <View style={styles.headerRight}>{right}</View>
    </View>
  );
}

export function PageTitle({ title, kicker, right }: { title: string; kicker?: string; right?: ReactNode }) {
  return (
    <View style={styles.pageTitle}>
      <View style={{ flex: 1 }}>
        {kicker ? <Text style={type.caption}>{kicker}</Text> : null}
        <Text style={type.display} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit>
          {title.toUpperCase()}
        </Text>
      </View>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.sm, minHeight: 56 },
  headerTitle: { flex: 1, alignItems: 'center', paddingHorizontal: spacing.sm },
  headerRight: { minWidth: 42, alignItems: 'flex-end', flexDirection: 'row', justifyContent: 'flex-end' },
  eyebrow: { color: colors.textMuted, fontFamily: fonts.medium, fontSize: 12, letterSpacing: 1.2 },
  title: { color: colors.text, fontFamily: fonts.bold, fontSize: 18 },
  pageTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.lg,
    gap: spacing.md,
  },
});
