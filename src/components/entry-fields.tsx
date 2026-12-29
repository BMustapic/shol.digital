import { useState } from 'react';
import { Pressable, StyleSheet, TextInput } from 'react-native';

import { CATEGORIES, categoryName, type CategoryId } from '@/constants/categories';
import { Font, Radius, Space } from '@/constants/theme';
import { showError } from '@/lib/confirm';
import { amountToText, currencyDecimals, parseAmount } from '@/lib/money';
import type { Kind } from '@/lib/types';
import { useLanguage } from '@/store/language';
import { useStore } from '@/store/store';
import { useTheme } from '@/store/theme';

import { AmountInput } from './amount-input';
import { closeModal } from './screen';
import { Card, CategoryIcon, Segments, Txt } from './ui';

const KINDS: Kind[] = ['expense', 'income'];

type Initial = { kind: Kind; amountCents: number; category: CategoryId; note: string };

/** The part of the form that single and recurring entries share. */
export function useEntryFields(initial: Initial | undefined) {
  const language = useLanguage();
  const text = language.entry;
  const { currency } = useStore().settings;
  const [kind, setKind] = useState<Kind>(initial?.kind ?? 'expense');
  const [amount, setAmount] = useState(() =>
    initial ? amountToText(initial.amountCents, currencyDecimals(currency), language) : ''
  );
  const [category, setCategory] = useState<CategoryId | null>(initial?.category ?? null);
  const [note, setNote] = useState(initial?.note ?? '');
  const amountCents = parseAmount(amount);

  return {
    kind,
    /** Switching kind clears the category, because each kind has its own. */
    setKind: (next: Kind) => {
      if (next === kind) return;
      setKind(next);
      setCategory(null);
    },
    amount,
    setAmount,
    category,
    setCategory,
    note,
    setNote,
    /** null until the form is complete. */
    value:
      amountCents !== null && category !== null
        ? { kind, amountCents, category, note: note.trim() }
        : null,
    /** What to do next, for the button. null when the form is complete. */
    missing:
      amountCents === null ? text.enterAmount : category === null ? text.chooseCategory : null,
  };
}

type Fields = ReturnType<typeof useEntryFields>;

export function EntryFields({ fields, autoFocus }: { fields: Fields; autoFocus?: boolean }) {
  const { colors } = useTheme();
  const language = useLanguage();
  const text = language.entry;
  return (
    <>
      <Segments
        options={KINDS.map((kind) => ({ value: kind, label: text.kinds[kind] }))}
        value={fields.kind}
        onChange={fields.setKind}
      />
      <AmountInput
        label={text.amount}
        value={fields.amount}
        onChange={fields.setAmount}
        autoFocus={autoFocus}
      />
      <Card style={styles.categories}>
        {CATEGORIES[fields.kind].map(({ id }) => {
          const label = categoryName(id, language);
          const selected = fields.category === id;
          return (
            <Pressable
              key={id}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={label}
              onPress={() => fields.setCategory(id)}
              style={[styles.category, selected && { backgroundColor: colors.accentSoft }]}>
              <CategoryIcon category={id} size={44} />
              <Txt variant="label" numberOfLines={1}>
                {label}
              </Txt>
            </Pressable>
          );
        })}
      </Card>
    </>
  );
}

export function NoteInput({ fields }: { fields: Fields }) {
  const { colors } = useTheme();
  const text = useLanguage().entry;
  return (
    <TextInput
      accessibilityLabel={text.note}
      value={fields.note}
      onChangeText={fields.setNote}
      placeholder={text.addNote}
      placeholderTextColor={colors.textSecondary}
      selectionColor={colors.accent}
      maxLength={100}
      returnKeyType="done"
      style={[styles.note, { color: colors.text, backgroundColor: colors.control }]}
    />
  );
}

/** Runs a save once, closes the screen after it, and reports a failure. */
export function useSave() {
  const language = useLanguage();
  const [busy, setBusy] = useState(false);
  const save = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
      closeModal();
    } catch {
      showError(language.entry.saveFailed, language.tryAgain);
      setBusy(false);
    }
  };
  return { busy, save };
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
  note: {
    height: 48,
    borderRadius: Radius.md,
    paddingHorizontal: Space.lg,
    fontFamily: Font.medium,
    fontSize: 16,
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
});
