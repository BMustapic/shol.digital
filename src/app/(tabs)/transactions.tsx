import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, SectionList, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ExpenseRow } from '@/components/expense-row';
import { Chip, EmptyState, Icon, RoundButton, Txt } from '@/components/ui';
import { CATEGORIES, type CategoryId } from '@/constants/categories';
import { Font, MaxWidth, Radius, Space } from '@/constants/theme';
import { useToday } from '@/hooks/use-today';
import { dayLabel } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { groupByDay, searchExpenses } from '@/lib/summary';
import { useStore } from '@/store/store';
import { useTheme } from '@/store/theme';

export default function TransactionsScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const today = useToday();
  const { expenses, settings } = useStore();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryId | null>(null);

  const days = groupByDay(searchExpenses(expenses, query, category));

  return (
    <View
      style={[
        styles.screen,
        { backgroundColor: colors.background, paddingTop: insets.top + Space.lg },
      ]}>
      <View style={styles.header}>
        <View style={styles.titleLine}>
          <Txt variant="title" accessibilityRole="header">
            Transactions
          </Txt>
          <RoundButton
            label="Add expense"
            icon={{ ios: 'plus', android: 'add', web: 'add' }}
            background="accent"
            color="onAccent"
            onPress={() => router.push('/expense')}
          />
        </View>
        <View style={[styles.search, { backgroundColor: colors.control }]}>
          <Icon
            name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }}
            size={20}
            color="textSecondary"
          />
          <TextInput
            accessibilityLabel="Search expenses"
            value={query}
            onChangeText={setQuery}
            placeholder="Search"
            placeholderTextColor={colors.textSecondary}
            selectionColor={colors.accent}
            autoCorrect={false}
            returnKeyType="search"
            clearButtonMode="while-editing"
            style={[styles.searchInput, { color: colors.text }]}
          />
        </View>
      </View>

      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.chips}>
          <Chip label="All" selected={category === null} onPress={() => setCategory(null)} />
          {CATEGORIES.map((c) => (
            <Chip
              key={c.id}
              label={c.label}
              selected={category === c.id}
              onPress={() => setCategory(category === c.id ? null : c.id)}
            />
          ))}
        </ScrollView>
      </View>

      <SectionList
        sections={days}
        keyExtractor={(expense) => expense.id}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.list}
        renderSectionHeader={({ section }) => (
          <View style={styles.day}>
            <Txt variant="label" color="textSecondary" accessibilityRole="header">
              {dayLabel(section.date, today)}
            </Txt>
            <Txt variant="label" color="textSecondary">
              {formatMoney(section.cents, settings.currency)}
            </Txt>
          </View>
        )}
        renderItem={({ item, index, section }) => (
          <View
            style={[
              styles.item,
              { backgroundColor: colors.card },
              index === 0 && styles.firstItem,
              index === section.data.length - 1 && styles.lastItem,
            ]}>
            <ExpenseRow expense={item} />
          </View>
        )}
        ListEmptyComponent={
          expenses.length === 0 ? (
            <EmptyState title="No expenses yet" message="Tap + to record your first one." />
          ) : (
            <EmptyState title="Nothing found" message="Try another word or category." />
          )
        }
      />
    </View>
  );
}

const column = { width: '100%', maxWidth: MaxWidth, alignSelf: 'center' } as const;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { ...column, paddingHorizontal: Space.lg, gap: Space.md },
  titleLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
    height: 44,
    borderRadius: Radius.pill,
    paddingHorizontal: Space.lg,
  },
  searchInput: {
    flex: 1,
    height: 44,
    padding: 0,
    fontFamily: Font.medium,
    fontSize: 16,
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
  chips: { gap: Space.sm, paddingHorizontal: Space.lg, paddingVertical: Space.md },
  list: { ...column, paddingHorizontal: Space.lg, paddingBottom: Space.xl },
  day: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: Space.xs,
    paddingTop: Space.lg,
    paddingBottom: Space.sm,
  },
  item: { overflow: 'hidden' },
  firstItem: { borderTopLeftRadius: Radius.card, borderTopRightRadius: Radius.card },
  lastItem: { borderBottomLeftRadius: Radius.card, borderBottomRightRadius: Radius.card },
});
