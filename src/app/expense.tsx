import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { AmountInput } from '@/components/amount-input';
import { DateField } from '@/components/date-field';
import { closeModal, ModalScreen } from '@/components/screen';
import { Button, Card, CategoryIcon, Chip, EmptyState, RoundButton, Txt } from '@/components/ui';
import { CATEGORIES, type CategoryId } from '@/constants/categories';
import { Font, Radius, Space } from '@/constants/theme';
import { useToday } from '@/hooks/use-today';
import { confirmDelete, showError } from '@/lib/confirm';
import { addDays } from '@/lib/dates';
import { amountToText, currencyDecimals, parseAmount } from '@/lib/money';
import { useStore } from '@/store/store';
import { useTheme } from '@/store/theme';

/** Adds an expense, or edits the one given as /expense?id=… */
export default function ExpenseScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { colors } = useTheme();
  const today = useToday();
  const { expenses, settings, addExpense, updateExpense, deleteExpense } = useStore();

  // Read once: after deleting, the form must not change while the screen slides away.
  const [existing] = useState(() => expenses.find((e) => e.id === id));
  const [amount, setAmount] = useState(() =>
    existing ? amountToText(existing.amountCents, currencyDecimals(settings.currency)) : ''
  );
  const [category, setCategory] = useState<CategoryId | null>(existing?.category ?? null);
  const [note, setNote] = useState(existing?.note ?? '');
  const [date, setDate] = useState(existing?.date ?? today);
  const [busy, setBusy] = useState(false);

  const amountCents = parseAmount(amount);
  const yesterday = addDays(today, -1);

  if (id && !existing) {
    return (
      <ModalScreen title="Edit expense">
        <EmptyState title="Expense not found" message="It may have been deleted." />
      </ModalScreen>
    );
  }

  const run = async (work: () => Promise<void>, failure: string) => {
    setBusy(true);
    try {
      await work();
      closeModal();
    } catch {
      showError(failure, 'Please try again.');
      setBusy(false);
    }
  };

  const onSave = () => {
    if (amountCents === null || category === null) return;
    const input = { amountCents, category, note: note.trim(), date };
    run(
      () => (existing ? updateExpense(existing.id, input) : addExpense(input)),
      'Could not save the expense'
    );
  };

  const onDelete = () => {
    if (!existing) return;
    if (confirmDelete('Delete this expense?', "This can't be undone.")) {
      run(() => deleteExpense(existing.id), 'Could not delete the expense');
    }
  };

  const saveLabel =
    amountCents === null
      ? 'Enter an amount'
      : category === null
        ? 'Choose a category'
        : existing
          ? 'Save changes'
          : 'Add expense';

  return (
    <ModalScreen
      title={existing ? 'Edit expense' : 'New expense'}
      action={
        existing && (
          <RoundButton
            label="Delete expense"
            icon={{ ios: 'trash', android: 'delete', web: 'delete' }}
            color="danger"
            onPress={onDelete}
          />
        )
      }
      footer={
        <Button
          label={saveLabel}
          disabled={busy || amountCents === null || category === null}
          onPress={onSave}
        />
      }>
      <AmountInput label="Amount" value={amount} onChange={setAmount} autoFocus={!existing} />

      <Card style={styles.categories}>
        {CATEGORIES.map(({ id: categoryId, label }) => {
          const selected = category === categoryId;
          return (
            <Pressable
              key={categoryId}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={label}
              onPress={() => setCategory(categoryId)}
              style={[styles.category, selected && { backgroundColor: colors.accentSoft }]}>
              <CategoryIcon category={categoryId} size={44} />
              <Txt variant="label" numberOfLines={1}>
                {label}
              </Txt>
            </Pressable>
          );
        })}
      </Card>

      <Card style={styles.details}>
        <TextInput
          accessibilityLabel="Note"
          value={note}
          onChangeText={setNote}
          placeholder="Add a note"
          placeholderTextColor={colors.textSecondary}
          selectionColor={colors.accent}
          maxLength={100}
          returnKeyType="done"
          style={[styles.note, { color: colors.text, backgroundColor: colors.control }]}
        />
        <View style={styles.dates}>
          <Chip label="Today" selected={date === today} onPress={() => setDate(today)} />
          <Chip
            label="Yesterday"
            selected={date === yesterday}
            onPress={() => setDate(yesterday)}
          />
          <DateField value={date} today={today} onChange={setDate} />
        </View>
      </Card>
    </ModalScreen>
  );
}

const styles = StyleSheet.create({
  categories: { flexDirection: 'row', flexWrap: 'wrap', padding: Space.sm },
  category: {
    width: '33.33%',
    alignItems: 'center',
    gap: Space.xs,
    paddingVertical: Space.md,
    borderRadius: Radius.md,
  },
  details: { gap: Space.md },
  note: {
    height: 48,
    borderRadius: Radius.md,
    paddingHorizontal: Space.lg,
    fontFamily: Font.medium,
    fontSize: 16,
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
  dates: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Space.sm },
});
