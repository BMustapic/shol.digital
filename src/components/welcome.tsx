import { useState } from 'react';
import { Image, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import icon from '@/assets/images/icon.png';
import { Font, MaxWidth, Radius, Space } from '@/constants/theme';
import { ServerError } from '@/lib/api';
import { useStore } from '@/store/store';
import { useTheme } from '@/store/theme';

import { Button, Card, Txt } from './ui';

function openedAsApp(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as { standalone?: boolean }).standalone === true
  );
}

/** Shown until this phone is paired with the home server. */
export function Welcome() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { pair, transactions } = useStore();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const digits = code.replace(/\D/g, '');
  const ready = name.trim() !== '' && digits.length === 8;

  const onSubmit = async () => {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      await pair(digits, name);
    } catch (e) {
      setError(
        e instanceof ServerError
          ? `${e.message}.`.replace('..', '.')
          : "Can't reach the home server. Check that this phone is on your home Wi-Fi."
      );
      setBusy(false);
    }
  };

  const field = [styles.field, { color: colors.text, backgroundColor: colors.control }];

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, { paddingTop: insets.top + Space.xxl }]}>
      <Image source={icon} style={styles.icon} />
      <View style={styles.intro}>
        <Txt variant="title" accessibilityRole="header">
          Connect this phone
        </Txt>
        <Txt color="textSecondary" style={styles.centered}>
          {transactions.length > 0
            ? 'This phone was disconnected. Everything you saved is still here.'
            : 'Everyone at home shares one list of expenses.'}
        </Txt>
      </View>

      {!openedAsApp() && (
        <Card>
          <Txt variant="small">
            Add this page to your Home Screen first, then open it from there. On iPhone: Share, then
            Add to Home Screen. On Android: the ⋮ menu, then Install app.
          </Txt>
        </Card>
      )}

      <Card style={styles.form}>
        <TextInput
          accessibilityLabel="Your name"
          value={name}
          onChangeText={setName}
          placeholder="Your name"
          placeholderTextColor={colors.textSecondary}
          maxLength={40}
          autoCapitalize="words"
          autoComplete="given-name"
          style={field}
        />
        <TextInput
          accessibilityLabel="Household code"
          value={code}
          onChangeText={setCode}
          placeholder="Household code"
          placeholderTextColor={colors.textSecondary}
          inputMode="numeric"
          maxLength={12}
          autoComplete="off"
          onSubmitEditing={onSubmit}
          style={field}
        />
        <Txt variant="small" color="textSecondary">
          The 8-digit code was shown when the laptop was set up. To see it again, run
          “sudo expense-tracker code” on the laptop.
        </Txt>
        {error && (
          <Txt variant="small" color="danger" accessibilityRole="alert">
            {error}
          </Txt>
        )}
        <Button label={busy ? 'Connecting…' : 'Connect'} disabled={!ready || busy} onPress={onSubmit} />
      </Card>
    </ScrollView>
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
  icon: { width: 72, height: 72, borderRadius: 18, alignSelf: 'center' },
  intro: { alignItems: 'center', gap: Space.xs },
  centered: { textAlign: 'center' },
  form: { gap: Space.md },
  field: {
    height: 52,
    borderRadius: Radius.md,
    paddingHorizontal: Space.lg,
    fontFamily: Font.medium,
    fontSize: 16,
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
});
