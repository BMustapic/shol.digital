import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ModalScreen } from '@/components/screen';
import { Card, CategoryIcon, EmptyState, RoundButton, Txt } from '@/components/ui';
import { categoryName } from '@/constants/categories';
import { Space } from '@/constants/theme';
import { useToday } from '@/hooks/use-today';
import { shortDayLabel } from '@/lib/dates';
import { formatSigned } from '@/lib/money';
import { nextDateAfter } from '@/lib/recurrence';
import type { Kind } from '@/lib/types';
import { useLanguage } from '@/store/language';
import { useStore } from '@/store/store';
import { useTheme } from '@/store/theme';

const GROUPS: Kind[] = ['income', 'expense'];

/** Every series that is still running, soonest first. */
export default function RecurringScreen() {
  const { colors } = useTheme();
  const today = useToday();
  const language = useLanguage();
  const text = language.series;
  const { recurring, settings } = useStore();
  const upcoming = recurring
    .map((series) => ({ ...series, next: nextDateAfter(series, today) }))
    .sort((a, b) => a.next.localeCompare(b.next));

  return (
    <ModalScreen
      title={language.recurring}
      action={
        <RoundButton
          label={text.add}
          icon={{ ios: 'plus', android: 'add', web: 'add' }}
          background="accent"
          color="onAccent"
          onPress={() => router.push({ pathname: '/transaction', params: { repeat: '1' } })}
        />
      }>
      {upcoming.length === 0 && (
        <Card>
          <EmptyState title={text.empty} message={text.emptyHelp} />
        </Card>
      )}
      {GROUPS.map((kind) => {
        const rows = upcoming.filter((r) => r.kind === kind);
        if (rows.length === 0) return null;
        return (
          <View key={kind} style={styles.group}>
            <Txt variant="label" color="textSecondary" accessibilityRole="header">
              {text.groups[kind]}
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
                    <Txt numberOfLines={1}>{note || categoryName(category, language)}</Txt>
                    <Txt variant="small" color="textSecondary">
                      {language.frequencies[frequency]} ·{' '}
                      {text.next(shortDayLabel(next, today, language))}
                    </Txt>
                  </View>
                  <Txt color={kind === 'income' ? 'positive' : 'text'}>
                    {formatSigned(
                      kind === 'income' ? amountCents : -amountCents,
                      settings.currency,
                      language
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
