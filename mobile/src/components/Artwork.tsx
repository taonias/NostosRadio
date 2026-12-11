import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { memo } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, fonts, radius as radii } from '@/theme';

const palettes: [string, string, ...string[]][] = [
  ['#FF4B50', '#A3141A', '#3A1012'],
  ['#ED2227', '#4A3335', '#2E3233'],
  ['#5A5F61', '#2E3233', '#1F2124'],
  ['#C41D22', '#1F2124'],
];

function hash(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return Math.abs(h);
}

type Props = {
  uri: string | null | undefined;
  seed: string;
  size?: number;
  radius?: number;
  label?: string;
  style?: StyleProp<ViewStyle>;
};

/** Show/episode artwork with a brand-gradient fallback when the station has no image. */
export const Artwork = memo(function Artwork({ uri, seed, size, radius = radii.md, label, style }: Props) {
  const dimension = size ? { width: size, height: size } : { width: '100%' as const, aspectRatio: 1 };
  const palette = palettes[hash(seed) % palettes.length];
  return (
    <View style={[styles.container, dimension, { borderRadius: radius }, style]}>
      <LinearGradient colors={palette} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
      {uri ? (
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={200}
          cachePolicy="memory-disk"
          recyclingKey={uri}
          accessibilityIgnoresInvertColors
        />
      ) : null}
      {label ? (
        <LinearGradient colors={['transparent', 'rgba(0,0,0,0.65)']} style={styles.labelScrim}>
          <Text style={styles.label} numberOfLines={2}>
            {label.toUpperCase()}
          </Text>
        </LinearGradient>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  container: { overflow: 'hidden', backgroundColor: colors.surface },
  labelScrim: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 12, paddingTop: 32 },
  label: { color: colors.text, fontFamily: fonts.bold, fontSize: 16, letterSpacing: 0.8 },
});
