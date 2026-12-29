import { StyleSheet, TextInput, View } from 'react-native';

import { Font, Radius, Space } from '@/constants/theme';
import { currencyDecimals, sanitizeAmount } from '@/lib/money';
import { useLanguage } from '@/store/language';
import { useStore } from '@/store/store';
import { useTheme } from '@/store/theme';

import { Txt } from './ui';

export function AmountInput({
  label,
  value,
  onChange,
  autoFocus,
}: {
  label: string;
  value: string;
  onChange: (text: string) => void;
  autoFocus?: boolean;
}) {
  const { colors } = useTheme();
  const language = useLanguage();
  const { currency } = useStore().settings;
  const decimals = currencyDecimals(currency);
  return (
    <View style={styles.container}>
      <TextInput
        accessibilityLabel={language.entry.amountIn(label, currency)}
        autoFocus={autoFocus}
        value={value}
        onChangeText={(text) => onChange(sanitizeAmount(text, decimals))}
        inputMode={decimals === 0 ? 'numeric' : 'decimal'}
        placeholder="0"
        placeholderTextColor={colors.textSecondary}
        selectionColor={colors.accent}
        maxFontSizeMultiplier={1.2}
        style={[styles.input, { color: colors.text }]}
      />
      <View style={[styles.currency, { backgroundColor: colors.control }]}>
        <Txt variant="label">{currency}</Txt>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', gap: Space.sm, paddingVertical: Space.lg },
  input: {
    alignSelf: 'stretch',
    textAlign: 'center',
    fontFamily: Font.bold,
    fontSize: 56,
    letterSpacing: -1.5,
    padding: 0,
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
  currency: {
    paddingHorizontal: Space.md,
    paddingVertical: Space.xs,
    borderRadius: Radius.pill,
  },
});
