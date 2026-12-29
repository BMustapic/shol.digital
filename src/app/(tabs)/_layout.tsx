import { Tabs } from 'expo-router/js-tabs';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/ui';
import { UndoBar } from '@/components/undo-bar';
import type { SymbolName } from '@/constants/categories';
import { Font } from '@/constants/theme';
import type { Language } from '@/lib/languages';
import { useLanguage } from '@/store/language';
import { useTheme } from '@/store/theme';

const TABS: { name: keyof Language['tabs']; icon: SymbolName }[] = [
  { name: 'index', icon: { ios: 'house.fill', android: 'home', web: 'home' } },
  {
    name: 'transactions',
    icon: { ios: 'list.bullet', android: 'receipt_long', web: 'receipt_long' },
  },
  {
    name: 'insights',
    icon: { ios: 'chart.bar.fill', android: 'bar_chart', web: 'bar_chart' },
  },
  {
    name: 'settings',
    icon: { ios: 'gearshape.fill', android: 'settings', web: 'settings' },
  },
];

const TAB_BAR_HEIGHT = 60;

export default function TabLayout() {
  const { colors } = useTheme();
  const language = useLanguage();
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.screen}>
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
        {TABS.map(({ name, icon }) => (
          <Tabs.Screen
            key={name}
            name={name}
            options={{
              title: language.tabs[name],
              tabBarIcon: ({ focused }) => (
                <Icon name={icon} size={24} color={focused ? 'accent' : 'textSecondary'} />
              ),
            }}
          />
        ))}
      </Tabs>
      <UndoBar bottom={TAB_BAR_HEIGHT + insets.bottom} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
});
