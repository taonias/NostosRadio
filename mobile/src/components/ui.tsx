import * as Haptics from 'expo-haptics';
import { memo, type ComponentType, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
  type PressableProps,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { useSettings } from '@/stores/settings';
import { colors, fonts, hitSlop, radius, spacing, type } from '@/theme';

import type { IconProps } from './icons';

export function haptic(): void {
  if (useSettings.getState().haptics) void Haptics.selectionAsync();
}

type Variant = keyof typeof type;

export function AppText({ variant = 'body', style, ...props }: TextProps & { variant?: Variant }) {
  return <Text {...props} style={[type[variant], style]} maxFontSizeMultiplier={1.6} />;
}

type ButtonProps = {
  label: string;
  onPress?: () => void;
  variant?: 'primary' | 'outline' | 'light' | 'ghost' | 'surface';
  icon?: ComponentType<IconProps>;
  loading?: boolean;
  disabled?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
};

export function Button({ label, onPress, variant = 'primary', icon: Icon, loading, disabled, compact, style, accessibilityLabel }: ButtonProps) {
  const palette = buttonPalette[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={() => {
        haptic();
        onPress?.();
      }}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        { backgroundColor: palette.bg, borderColor: palette.border },
        (pressed || disabled) && { opacity: disabled ? 0.5 : 0.85 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={palette.fg} />
      ) : (
        <>
          {Icon ? <Icon size={compact ? 16 : 20} color={palette.fg} weight="bold" /> : null}
          <Text style={[styles.buttonLabel, compact && styles.buttonLabelCompact, { color: palette.fg }]} numberOfLines={1}>
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

const buttonPalette = {
  primary: { bg: colors.accent, fg: colors.text, border: colors.accent },
  outline: { bg: 'transparent', fg: colors.text, border: colors.border },
  light: { bg: colors.text, fg: colors.background, border: colors.text },
  ghost: { bg: 'transparent', fg: colors.accentText, border: 'transparent' },
  surface: { bg: colors.surface, fg: colors.text, border: colors.border },
} as const;

type IconButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  icon: ComponentType<IconProps>;
  label: string;
  size?: number;
  variant?: 'plain' | 'surface' | 'accent';
  color?: string;
  weight?: IconProps['weight'];
  style?: StyleProp<ViewStyle>;
};

export const IconButton = memo(function IconButton({
  icon: Icon,
  label,
  size = 22,
  variant = 'plain',
  color,
  weight = 'regular',
  style,
  onPress,
  ...rest
}: IconButtonProps) {
  const dimension = variant === 'plain' ? size + 20 : size + 26;
  return (
    <Pressable
      {...rest}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={hitSlop}
      onPress={(e) => {
        haptic();
        onPress?.(e);
      }}
      style={({ pressed }) => [
        styles.iconButton,
        { width: dimension, height: dimension, borderRadius: dimension / 2 },
        variant === 'surface' && { backgroundColor: colors.surface },
        variant === 'accent' && { backgroundColor: colors.accent },
        pressed && { opacity: 0.7 },
        style,
      ]}
    >
      <Icon size={size} color={color ?? colors.text} weight={variant === 'accent' ? 'fill' : weight} />
    </Pressable>
  );
});

export function Chip({ label, selected, onPress, style }: { label: string; selected?: boolean; onPress?: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={() => {
        haptic();
        onPress?.();
      }}
      style={({ pressed }) => [styles.chip, selected && styles.chipSelected, pressed && { opacity: 0.8 }, style]}
    >
      <Text style={[styles.chipLabel, selected && styles.chipLabelSelected]}>{label}</Text>
    </Pressable>
  );
}

export function Tag({ label }: { label: string }) {
  return (
    <View style={styles.tag}>
      <Text style={styles.tagLabel}>{label}</Text>
    </View>
  );
}

export function LiveBadge({ label, small, subtle }: { label: string; small?: boolean; subtle?: boolean }) {
  return (
    <View style={[styles.liveBadge, small && styles.liveBadgeSmall, subtle && { backgroundColor: colors.accentSoft }]}>
      {!small ? <View style={styles.liveDot} /> : null}
      <Text style={[styles.liveLabel, small && { fontSize: 10 }]}>{label.toUpperCase()}</Text>
    </View>
  );
}

export function SectionHeader({ title, action, onAction, style }: { title: string; action?: string; onAction?: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.sectionHeader, style]}>
      <AppText variant="heading" accessibilityRole="header">
        {title}
      </AppText>
      {action && onAction ? (
        <Pressable onPress={onAction} hitSlop={hitSlop} accessibilityRole="button">
          <Text style={styles.sectionAction}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function ProgressBar({ value, style, height = 4 }: { value: number; style?: StyleProp<ViewStyle>; height?: number }) {
  return (
    <View style={[styles.progressTrack, { height, borderRadius: height / 2 }, style]}>
      <View style={[styles.progressFill, { width: `${Math.min(100, Math.max(0, value * 100))}%`, borderRadius: height / 2 }]} />
    </View>
  );
}

export function ToggleRow({ title, subtitle, value, onValueChange, disabled }: { title: string; subtitle?: string; value: boolean; onValueChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <View style={styles.settingRow}>
      <View style={{ flex: 1, paddingRight: spacing.md }}>
        <AppText variant="bodyStrong">{title}</AppText>
        {subtitle ? <AppText variant="caption">{subtitle}</AppText> : null}
      </View>
      <Switch
        accessibilityLabel={title}
        value={value}
        disabled={disabled}
        onValueChange={(v) => {
          haptic();
          onValueChange(v);
        }}
        trackColor={{ false: colors.surfaceRaised, true: colors.accent }}
        thumbColor={colors.text}
        ios_backgroundColor={colors.surfaceRaised}
      />
    </View>
  );
}

export function LinkRow({ title, subtitle, icon: Icon, onPress, danger, value }: { title: string; subtitle?: string; icon?: ComponentType<IconProps>; onPress: () => void; danger?: boolean; value?: string }) {
  const color = danger ? colors.accentText : colors.text;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.settingRow, pressed && { opacity: 0.7 }]}>
      {Icon ? <Icon size={24} color={color} style={{ marginRight: spacing.lg }} /> : null}
      <View style={{ flex: 1 }}>
        <AppText variant="subheading" style={{ color }}>
          {title}
        </AppText>
        {subtitle ? <AppText variant="caption">{subtitle}</AppText> : null}
      </View>
      {value ? <AppText variant="caption" style={{ marginRight: spacing.xs }}>{value}</AppText> : null}
      {!danger ? <CaretRightGlyph /> : null}
    </Pressable>
  );
}

function CaretRightGlyph() {
  return <Text style={{ color: colors.textMuted, fontSize: 20, fontFamily: fonts.medium }}>›</Text>;
}

export function Segmented<T extends string>({ options, value, onChange, style }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.segmented, style]} accessibilityRole="tablist">
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => {
              haptic();
              onChange(option.value);
            }}
            style={[styles.segment, selected && styles.segmentSelected]}
          >
            <Text style={[styles.segmentLabel, selected && styles.segmentLabelSelected]} numberOfLines={1}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.divider, style]} />;
}

export function Loading({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ padding: spacing.xxl, alignItems: 'center' }, style]}>
      <ActivityIndicator color={colors.accent} />
    </View>
  );
}

export function Avatar({ initials: text, size = 48, style }: { initials: string; size?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }, style]}>
      <Text style={{ color: colors.text, fontFamily: fonts.bold, fontSize: size * 0.36 }}>{text || '♪'}</Text>
    </View>
  );
}

export const textStyles = StyleSheet.create({
  muted: { color: colors.textMuted } as TextStyle,
  accent: { color: colors.accentText } as TextStyle,
});

const styles = StyleSheet.create({
  button: {
    minHeight: 52,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.xl,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderWidth: 1,
  },
  buttonCompact: { minHeight: 40, paddingHorizontal: spacing.lg },
  buttonLabel: { fontFamily: fonts.bold, fontSize: 16 },
  buttonLabelCompact: { fontSize: 14 },
  iconButton: { alignItems: 'center', justifyContent: 'center' },
  chip: {
    paddingHorizontal: spacing.lg,
    minHeight: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
  },
  chipSelected: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipLabel: { color: colors.text, fontFamily: fonts.regular, fontSize: 15 },
  chipLabelSelected: { fontFamily: fonts.bold },
  tag: { backgroundColor: colors.surface, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 4 },
  tagLabel: { color: colors.textMuted, fontFamily: fonts.regular, fontSize: 13 },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.accent,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    alignSelf: 'flex-start',
  },
  liveBadgeSmall: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.text },
  liveLabel: { color: colors.text, fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1.2 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md },
  sectionAction: { color: colors.accentText, fontFamily: fonts.bold, fontSize: 15 },
  progressTrack: { backgroundColor: colors.surfaceRaised, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: colors.accent },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 64,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  segmented: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radius.md, padding: 4 },
  segment: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm, paddingHorizontal: spacing.sm },
  segmentSelected: { backgroundColor: colors.surfaceRaised },
  segmentLabel: { color: colors.textMuted, fontFamily: fonts.regular, fontSize: 15 },
  segmentLabelSelected: { color: colors.text, fontFamily: fonts.bold },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.divider },
  avatar: { backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
});
