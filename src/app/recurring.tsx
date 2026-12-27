import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ModalScreen } from '@/components/screen';
import { Card, CategoryIcon, EmptyState, RoundButton, Txt } from '@/components/ui';
import { getCategory } from '@/constants/categories';
import { Space } from '@/constants/theme';
import { useToday } from '@/hooks/use-today';
import { shortDayLabel } from '@/lib/dates';
import { formatSigned } from '@/lib/money';
import { FREQUENCIES, nextDateAfter } from '@/lib/recurrence';
import type { Kind } from '@/lib/types';
import { useStore } from '@/store/store';
import { useTheme } from '@/store/theme';

const GROUPS: { kind: Kind; title: string }[] = [
  { kind: 'income', title: 'Income' },
  { kind: 'expense', title: 'Expenses' },
];

/** Every series that is still running, soonest first. */
export default function RecurringScreen() {
  const { colors } = useTheme();
  const today = useToday();
  const { recurring, settings } = useStore();
  const upcoming = recurring
    .map((series) => ({ ...series, next: nextDateAfter(series, today) }))
    .sort((a, b) => a.next.localeCompare(b.next));

  return (
    <ModalScreen
      title="Recurring"
      action={
        <RoundButton
          label="Add recurring"
          icon={{ ios: 'plus', android: 'add', web: 'add' }}
          background="accent"
          color="onAccent"
          onPress={() => router.push({ pathname: '/transaction', params: { repeat: '1' } })}
        />
      }>
      {upcoming.length === 0 && (
        <Card>
          <EmptyState
            title="Nothing repeats yet"
            message="Tap + to add rent, salary, subscriptions and anything else that comes back."
          />
        </Card>
      )}
      {GROUPS.map(({ kind, title }) => {
        const rows = upcoming.filter((r) => r.kind === kind);
        if (rows.length === 0) return null;
        return (
          <View key={kind} style={styles.group}>
            <Txt variant="label" color="textSecondary" accessibilityRole="header">
              {title}
            </Txt>
            <Card style={styles.list}>
              {rows.map(({ id, category, note, amountCents, frequency, next }) => (
                <Pressable
                  key={id}
                  accessibilityRole="button"
                  onPress={() => router.push({ pathname: '/recurring-edit', params: { id } })}
                  style={({ pressed }) => [
                    styles.row,
                    pressed && { backgroundColor: colors.pressed },
                  ]}>
                  <CategoryIcon category={category} />
                  <View style={styles.text}>
                    <Txt numberOfLines={1}>{note || getCategory(category).label}</Txt>
                    <Txt variant="small" color="textSecondary" numberOfLines={1}>
                      {FREQUENCIES.find((f) => f.value === frequency)?.label} · Next:{' '}
                      {shortDayLabel(next, today)}
                    </Txt>
                  </View>
                  <Txt color={kind === 'income' ? 'positive' : 'text'}>
                    {formatSigned(
                      kind === 'income' ? amountCents : -amountCents,
                      settings.currency
                    )}
                  </Txt>
                </Pressable>
              ))}
            </Card>
          </View>
        );
      })}
    </ModalScreen>
  );
}

const styles = StyleSheet.create({
  group: { gap: Space.sm },
  list: { padding: 0, paddingVertical: Space.sm },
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
