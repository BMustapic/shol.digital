import { Tabs } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/ui';
import type { SymbolName } from '@/constants/categories';
import { Font } from '@/constants/theme';
import { useTheme } from '@/store/theme';

const TABS: { name: string; title: string; icon: SymbolName }[] = [
  { name: 'index', title: 'Home', icon: { ios: 'house.fill', android: 'home', web: 'home' } },
  {
    name: 'transactions',
    title: 'Transactions',
    icon: { ios: 'list.bullet', android: 'receipt_long', web: 'receipt_long' },
  },
  {
    name: 'insights',
    title: 'Insights',
    icon: { ios: 'chart.bar.fill', android: 'bar_chart', web: 'bar_chart' },
  },
  {
    name: 'settings',
    title: 'Settings',
    icon: { ios: 'gearshape.fill', android: 'settings', web: 'settings' },
  },
];

const TAB_BAR_HEIGHT = 60;

export default function TabLayout() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarStyle: {
          height: TAB_BAR_HEIGHT + insets.bottom,
          paddingTop: 4,
          backgroundColor: colors.card,
          borderTopColor: colors.border,
        },
        tabBarLabelStyle: { fontFamily: Font.medium, fontSize: 11 },
      }}>
      {TABS.map(({ name, title, icon }) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title,
            tabBarIcon: ({ focused }) => (
              <Icon name={icon} size={24} color={focused ? 'accent' : 'textSecondary'} />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
