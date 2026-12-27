import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AmountInput } from '@/components/amount-input';
import { closeModal, ModalScreen } from '@/components/screen';
import { Button, Txt } from '@/components/ui';
import { Space } from '@/constants/theme';
import { showError } from '@/lib/confirm';
import { amountToText, currencyDecimals, parseAmount } from '@/lib/money';
import { useStore } from '@/store/store';

export default function BudgetScreen() {
  const { settings, updateSettings } = useStore();
  const { currency, monthlyBudgetCents } = settings;
  const [amount, setAmount] = useState(() =>
    monthlyBudgetCents === null ? '' : amountToText(monthlyBudgetCents, currencyDecimals(currency))
  );
  const cents = parseAmount(amount);

  const save = async (value: number | null) => {
    try {
      await updateSettings({ monthlyBudgetCents: value });
      closeModal();
    } catch {
      showError('Could not save the budget', 'Please try again.');
    }
  };

  return (
    <ModalScreen
      title="Monthly budget"
      footer={
        <View style={styles.footer}>
          {monthlyBudgetCents !== null && (
            <Button tone="danger" label="Remove budget" onPress={() => save(null)} />
          )}
          <Button
            label={cents === null ? 'Enter an amount' : 'Save budget'}
            disabled={cents === null}
            onPress={() => save(cents)}
          />
        </View>
      }>
      <AmountInput label="Monthly budget" value={amount} onChange={setAmount} autoFocus />
      <Txt variant="small" color="textSecondary" style={styles.hint}>
        The same amount applies to every month. Home shows how much you have left.
      </Txt>
    </ModalScreen>
  );
}

const styles = StyleSheet.create({
  footer: { gap: Space.xs },
  hint: { textAlign: 'center' },
});
