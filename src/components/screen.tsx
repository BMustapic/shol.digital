import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaxWidth, Space } from '@/constants/theme';
import { useKeyboardInset } from '@/hooks/use-keyboard-inset';
import { useLanguage } from '@/store/language';
import { useTheme } from '@/store/theme';

import { RoundButton, Txt } from './ui';

/** Scrolling tab screen with a large title. */
export function TabScreen({ title, children }: { title: string; children: ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + Space.lg }]}>
      <Txt variant="title" accessibilityRole="header">
        {title}
      </Txt>
      {children}
    </ScrollView>
  );
}

export function closeModal() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

/** Full-screen modal: close button, scrolling content and a button kept above the keyboard. */
export function ModalScreen({
  title,
  action,
  children,
  footer,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const language = useLanguage();
  const keyboard = useKeyboardInset();
  return (
    <View
      style={[
        styles.modal,
        { backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: keyboard },
      ]}>
      <View style={styles.header}>
        <View style={styles.side}>
          <RoundButton
            icon={{ ios: 'xmark', android: 'close', web: 'close' }}
            label={language.close}
            onPress={closeModal}
          />
        </View>
        <Txt variant="heading" accessibilityRole="header">
          {title}
        </Txt>
        <View style={[styles.side, styles.end]}>{action}</View>
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        style={styles.scroll}
        contentContainerStyle={styles.content}>
        {children}
      </ScrollView>
      {footer && (
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, Space.lg) }]}>
          {footer}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    width: '100%',
    maxWidth: MaxWidth,
    alignSelf: 'center',
    padding: Space.lg,
    gap: Space.lg,
  },
  modal: { flex: 1 },
  scroll: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Space.lg,
    paddingVertical: Space.sm,
  },
  side: { width: 44 },
  end: { alignItems: 'flex-end' },
  footer: {
    width: '100%',
    maxWidth: MaxWidth,
    alignSelf: 'center',
    paddingHorizontal: Space.lg,
    paddingTop: Space.sm,
  },
});
