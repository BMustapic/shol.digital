import { useState } from 'react';
import { Image, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import icon from '@/assets/images/icon.png';
import { Font, MaxWidth, Radius, Space } from '@/constants/theme';
import { ServerError } from '@/lib/api';
import { errorText } from '@/lib/languages';
import { useLanguage } from '@/store/language';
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
  const language = useLanguage();
  const text = language.welcome;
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
      setError(e instanceof ServerError ? errorText(e.code, language) : text.unreachable);
      setBusy(false);
    }
  };

  const field = [styles.field, { color: colors.text, backgroundColor: colors.control }];

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, { paddingTop: insets.top + Space.xxl }]}>
      <View style={styles.brand}>
        <Image source={icon} style={styles.icon} accessibilityLabel="Shol.Digital" />
        <Txt variant="label" color="accent">
          {text.slogan}
        </Txt>
      </View>
      <View style={styles.intro}>
        <Txt variant="title" accessibilityRole="header">
          {text.title}
        </Txt>
        <Txt color="textSecondary" style={styles.centered}>
          {transactions.length > 0 ? text.disconnected : text.intro}
        </Txt>
      </View>

      {!openedAsApp() && (
        <Card>
          <Txt variant="small">{text.install}</Txt>
        </Card>
      )}

      <Card style={styles.form}>
        <TextInput
          accessibilityLabel={text.name}
          value={name}
          onChangeText={setName}
          placeholder={text.name}
          placeholderTextColor={colors.textSecondary}
          maxLength={40}
          autoCapitalize="words"
          autoComplete="given-name"
          style={field}
        />
        <TextInput
          accessibilityLabel={text.code}
          value={code}
          onChangeText={setCode}
          placeholder={text.code}
          placeholderTextColor={colors.textSecondary}
          inputMode="numeric"
          maxLength={12}
          autoComplete="off"
          onSubmitEditing={onSubmit}
          style={field}
        />
        <Txt variant="small" color="textSecondary">
          {text.codeHelp}
        </Txt>
        {error && (
          <Txt variant="small" color="danger" accessibilityRole="alert">
            {error}
          </Txt>
        )}
        <Button label={busy ? text.connecting : text.connect} disabled={!ready || busy} onPress={onSubmit} />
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
  brand: { alignItems: 'center', gap: Space.md },
  icon: { width: 88, height: 88, borderRadius: 22 },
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
