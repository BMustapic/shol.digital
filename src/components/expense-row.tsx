import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { getCategory } from '@/constants/categories';
import { Space } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import type { Expense } from '@/lib/types';
import { useStore } from '@/store/store';
import { useTheme } from '@/store/theme';

import { CategoryIcon, Txt } from './ui';

/** `detail` is added to the second line, before the name of who added it. */
export function ExpenseRow({ expense, detail }: { expense: Expense; detail?: string }) {
  const { colors } = useTheme();
  const { currency } = useStore().settings;
  const category = getCategory(expense.category).label;
  const secondLine = [expense.note ? category : null, detail, expense.addedBy]
    .filter(Boolean)
   .join(' · ');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Opens this expense for editing"
      onPress={() => router.push({ pathname: '/expense', params: { id: expense.id } })}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.pressed }]}>
      <CategoryIcon category={expense.category} />
      <View style={styles.text}>
        <Txt numberOfLines={1}>{expense.note || category}</Txt>
        <Txt variant="small" color="textSecondary" numberOfLines={1}>
          {secondLine}
        </Txt>
      </View>
      <Txt>{formatMoney(expense.amountCents, currency)}</Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
    paddingHorizontal: Space.lg,
    paddingVertical: Space.sm,
  },
  text: { flex: 1 },
});
