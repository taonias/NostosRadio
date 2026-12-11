import { memo, useEffect } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming, Easing } from 'react-native-reanimated';

import { useSettings } from '@/stores/settings';
import { colors } from '@/theme';

const BAR_PATTERN = [0.35, 0.7, 0.5, 0.9, 0.6, 0.4, 0.8, 1, 0.55, 0.3, 0.65, 0.85, 0.45, 0.7, 0.5, 0.95, 0.6, 0.35, 0.75, 0.5];

const Bar = memo(function Bar({ base, index, active, animate, color }: { base: number; index: number; active: boolean; animate: boolean; color: string }) {
  const scale = useSharedValue(base);
  useEffect(() => {
    if (animate && active) {
      scale.value = withRepeat(withTiming(Math.max(0.2, 1.15 - base), { duration: 380 + (index % 5) * 90, easing: Easing.inOut(Easing.quad) }), -1, true);
    } else {
      cancelAnimation(scale);
      scale.value = withTiming(base, { duration: 200 });
    }
    return () => cancelAnimation(scale);
  }, [animate, active, base, index, scale]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleY: scale.value }] }));
  return <Animated.View style={[styles.bar, { backgroundColor: color }, style]} />;
});

/** Decorative live-audio waveform. Static when playback is paused or "Reduce motion" is on. */
export function Waveform({ playing, bars = 40, progress = 0.55, height = 56, style }: { playing: boolean; bars?: number; progress?: number; height?: number; style?: StyleProp<ViewStyle> }) {
  const reduceMotion = useSettings((s) => s.reduceMotion);
  return (
    <View style={[styles.container, { height }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: bars }, (_, i) => (
        <Bar
          key={i}
          index={i}
          base={BAR_PATTERN[i % BAR_PATTERN.length]}
          active={i / bars <= progress}
          animate={playing && !reduceMotion}
          color={i / bars <= progress ? colors.accent : colors.surfaceRaised}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  bar: { width: 3, height: '100%', borderRadius: 2 },
});
