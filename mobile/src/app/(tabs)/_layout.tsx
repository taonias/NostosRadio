import { Tabs } from 'expo-router/js-tabs';
import type { ComponentType } from 'react';

import { BookmarkSimple, Broadcast, CalendarBlank, MagnifyingGlass, User, type IconProps } from '@/components/icons';
import { TabBarWithPlayer } from '@/components/TabBar';
import { useT } from '@/i18n';
import { colors, fonts, TAB_BAR_HEIGHT } from '@/theme';

const icon = (Icon: ComponentType<IconProps>) =>
  function TabIcon({ color, focused }: { color: unknown; focused: boolean }) {
    return <Icon size={26} color={String(color)} weight={focused ? 'bold' : 'regular'} />;
  };

export default function TabsLayout() {
  const { t } = useT();
  return (
    <Tabs
      tabBar={(props) => <TabBarWithPlayer {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accentText,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.background, borderTopColor: colors.divider, minHeight: TAB_BAR_HEIGHT },
        tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 12 },
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t.tabs.live, tabBarIcon: icon(Broadcast) }} />
      <Tabs.Screen name="schedule" options={{ title: t.tabs.schedule, tabBarIcon: icon(CalendarBlank) }} />
      <Tabs.Screen name="discover" options={{ title: t.tabs.discover, tabBarIcon: icon(MagnifyingGlass) }} />
      <Tabs.Screen name="library" options={{ title: t.tabs.library, tabBarIcon: icon(BookmarkSimple) }} />
      <Tabs.Screen name="profile" options={{ title: t.tabs.profile, tabBarIcon: icon(User) }} />
    </Tabs>
  );
}
