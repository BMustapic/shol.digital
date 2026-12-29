import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, SectionList, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TransactionRow } from '@/components/transaction-row';
import { Chip, EmptyState, Icon, RoundButton, Txt } from '@/components/ui';
import { CATEGORIES, categoryName } from '@/constants/categories';
import { Font, MaxWidth, Radius, Space } from '@/constants/theme';
import { useToday } from '@/hooks/use-today';
import { dayLabel } from '@/lib/dates';
import { formatSigned } from '@/lib/money';
import { type Filter, groupByDay, searchTransactions } from '@/lib/summary';
import { useLanguage } from '@/store/language';
import { useStore } from '@/store/store';
import { useTheme } from '@/store/theme';

export default function TransactionsScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const today = useToday();
  const language = useLanguage();
  const text = language.transactions;
  const { transactions, settings } = useStore();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>(null);

  const days = groupByDay(searchTransactions(transactions, query, filter, language));

  return (
    <View
      style={[
        styles.screen,
        { backgroundColor: colors.background, paddingTop: insets.top + Space.lg },
      ]}>
      <View style={styles.header}>
        <View style={styles.titleLine}>
          <Txt variant="title" accessibilityRole="header">
            {language.tabs.transactions}
          </Txt>
          <RoundButton
            label={text.add}
            icon={{ ios: 'plus', android: 'add', web: 'add' }}
            background="accent"
            color="onAccent"
            onPress={() => router.push('/transaction')}
          />
        </View>
        <View style={[styles.search, { backgroundColor: colors.control }]}>
          <Icon
            name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }}
            size={20}
            color="textSecondary"
          />
          <TextInput
            accessibilityLabel={text.search}
            value={query}
            onChangeText={setQuery}
            placeholder={text.searchPlaceholder}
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
          <Chip label={text.all} selected={filter === null} onPress={() => setFilter(null)} />
          <Chip
            label={text.income}
            selected={filter === 'income'}
            onPress={() => setFilter(filter === 'income' ? null : 'income')}
          />
          {CATEGORIES.expense.map((c) => (
            <Chip
              key={c.id}
              label={categoryName(c.id, language)}
              selected={filter === c.id}
              onPress={() => setFilter(filter === c.id ? null : c.id)}
            />
          ))}
        </ScrollView>
      </View>

      <SectionList
        sections={days}
        keyExtractor={(transaction) => transaction.id}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.list}
        renderSectionHeader={({ section }) => (
          <View style={styles.day}>
            <Txt variant="label" color="textSecondary" accessibilityRole="header">
              {dayLabel(section.date, today, language)}
            </Txt>
            <Txt variant="label" color="textSecondary">
              {formatSigned(section.netCents, settings.currency, language)}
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
            <TransactionRow transaction={item} />
          </View>
        )}
        ListEmptyComponent={
          transactions.length === 0 ? (
            <EmptyState title={language.nothingYet} message={text.empty} />
          ) : (
            <EmptyState title={text.nothingFound} message={text.nothingFoundHelp} />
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
