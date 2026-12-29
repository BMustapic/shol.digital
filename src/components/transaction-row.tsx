import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { categoryName } from '@/constants/categories';
import { Space } from '@/constants/theme';
import { formatSigned } from '@/lib/money';
import { net } from '@/lib/summary';
import type { Transaction } from '@/lib/types';
import { useLanguage } from '@/store/language';
import { useStore } from '@/store/store';
import { useTheme } from '@/store/theme';

import { CategoryIcon, Icon, Txt } from './ui';

export const REPEAT_ICON = { ios: 'repeat', android: 'repeat', web: 'repeat' } as const;

/** `detail` is added to the second line, before the name of who added it. */
export function TransactionRow({
  transaction,
  detail,
}: {
  transaction: Transaction;
  detail?: string;
}) {
  const { colors } = useTheme();
  const language = useLanguage();
  const { currency } = useStore().settings;
  const { id, kind, note, addedBy, recurringId } = transaction;
  const category = categoryName(transaction.category, language);
  const secondLine = [note ? category : null, detail, addedBy].filter(Boolean).join(' · ');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={language.transactions.opensEntry}
      onPress={() => router.push({ pathname: '/transaction', params: { id } })}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.pressed }]}>
      <CategoryIcon category={transaction.category} />
      <View style={styles.text}>
        <Txt numberOfLines={1}>{note || category}</Txt>
        <View style={styles.secondLine}>
          {recurringId && <Icon name={REPEAT_ICON} size={14} color="textSecondary" />}
          <Txt variant="small" color="textSecondary" numberOfLines={1} style={styles.shrink}>
            {secondLine}
          </Txt>
        </View>
      </View>
      <Txt color={kind === 'income' ? 'positive' : 'text'}>
        {formatSigned(net([transaction]), currency, language)}
      </Txt>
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
  secondLine: { flexDirection: 'row', alignItems: 'center', gap: Space.xs },
  shrink: { flexShrink: 1 },
});
