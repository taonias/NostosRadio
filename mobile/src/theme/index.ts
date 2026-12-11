import { StyleSheet, type TextStyle } from 'react-native';

export const colors = {
  background: '#1F2124',
  surface: '#2E3233',
  surfaceRaised: '#3A3E40',
  border: '#3D4041',
  divider: '#343839',
  accent: '#ED2227',
  accentText: '#FF4247',
  accentDeep: '#7A1114',
  accentSoft: 'rgba(237, 34, 39, 0.16)',
  text: '#FFFFFF',
  textMuted: '#A8AEB1',
  textFaint: '#6F7578',
  warning: '#F5B400',
  warningSurface: '#3B2C05',
  success: '#3DDC84',
  overlay: 'rgba(0, 0, 0, 0.6)',
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { sm: 8, md: 14, lg: 20, xl: 28, pill: 999 } as const;

export const fonts = {
  regular: 'Roboto_400Regular',
  medium: 'Roboto_500Medium',
  bold: 'Roboto_700Bold',
  black: 'Roboto_900Black',
  mono: 'RobotoMono_400Regular',
  monoMedium: 'RobotoMono_500Medium',
  display: 'RubikMonoOne_400Regular',
} as const;

export const type = {
  display: { fontFamily: fonts.display, fontSize: 26, letterSpacing: 1, color: colors.text },
  displaySm: { fontFamily: fonts.display, fontSize: 20, letterSpacing: 1, color: colors.text },
  title: { fontFamily: fonts.bold, fontSize: 24, color: colors.text },
  heading: { fontFamily: fonts.bold, fontSize: 19, color: colors.text },
  subheading: { fontFamily: fonts.medium, fontSize: 16, color: colors.text },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: colors.text },
  bodyStrong: { fontFamily: fonts.medium, fontSize: 15, color: colors.text },
  caption: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted },
  label: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase', color: colors.textMuted },
  mono: { fontFamily: fonts.mono, fontSize: 13, color: colors.textMuted },
} satisfies Record<string, TextStyle>;

export const hitSlop = { top: 10, bottom: 10, left: 10, right: 10 } as const;

export const MINI_PLAYER_HEIGHT = 64;
export const TAB_BAR_HEIGHT = 60;

export const shared = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  row: { flexDirection: 'row', alignItems: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.divider },
});
