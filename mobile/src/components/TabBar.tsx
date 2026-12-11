import { BottomTabBar, type BottomTabBarProps } from 'expo-router/js-tabs';
import { View } from 'react-native';

import { colors } from '@/theme';

import { MiniPlayer } from './MiniPlayer';
import { StreamErrorBanner } from './states';

/** Default tab bar with the stream banner and mini player stacked above it. */
export function TabBarWithPlayer(props: BottomTabBarProps) {
  return (
    <View style={{ backgroundColor: 'transparent' }}>
      <StreamErrorBanner />
      <MiniPlayer />
      <View style={{ backgroundColor: colors.background }}>
        <BottomTabBar {...props} />
      </View>
    </View>
  );
}
