import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AmountInput } from '@/components/amount-input';
import { closeModal, ModalScreen } from '@/components/screen';
import { Button, Txt } from '@/components/ui';
import { Space } from '@/constants/theme';
import { showError } from '@/lib/confirm';
import { amountToText, currencyDecimals, parseAmount } from '@/lib/money';
import { useLanguage } from '@/store/language';
import { useStore } from '@/store/store';

export default function BudgetScreen() {
  const language = useLanguage();
  const text = language.budget;
  const { settings, updateSettings } = useStore();
  const { currency, monthlyBudgetCents } = settings;
  const [amount, setAmount] = useState(() =>
    monthlyBudgetCents === null
      ? ''
      : amountToText(monthlyBudgetCents, currencyDecimals(currency), language)
  );
  const cents = parseAmount(amount);

  const save = async (value: number | null) => {
    try {
      await updateSettings({ monthlyBudgetCents: value });
      closeModal();
    } catch {
      showError(text.saveFailed, language.tryAgain);
    }
  };

  return (
    <ModalScreen
      title={text.title}
      footer={
        <View style={styles.footer}>
          {monthlyBudgetCents !== null && (
            <Button tone="danger" label={text.remove} onPress={() => save(null)} />
          )}
          <Button
            label={cents === null ? language.entry.enterAmount : text.save}
            disabled={cents === null}
            onPress={() => save(cents)}
          />
        </View>
      }>
      <AmountInput label={text.title} value={amount} onChange={setAmount} autoFocus />
      <Txt variant="small" color="textSecondary" style={styles.hint}>
        {text.help}
      </Txt>
    </ModalScreen>
  );
}

const styles = StyleSheet.create({
  footer: { gap: Space.xs },
  hint: { textAlign: 'center' },
});
