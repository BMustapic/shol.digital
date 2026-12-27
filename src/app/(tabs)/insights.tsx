import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { CategoryBars } from '@/components/category-bars';
import { MonthChart } from '@/components/month-chart';
import { TabScreen } from '@/components/screen';
import { Card, EmptyState, HeroAmount, RoundButton, Segments, Txt } from '@/components/ui';
import { Space } from '@/constants/theme';
import { useToday } from '@/hooks/use-today';
import { addMonths, monthLabel, monthName, monthOf } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import {
  changeFromPreviousMonth,
  inMonth,
  monthlyTotals,
  ofKind,
  sum,
  totalsByCategory,
} from '@/lib/summary';
import type { Kind, Transaction } from '@/lib/types';
import { useStore } from '@/store/store';

const MONTHS_SHOWN = 6;

const KINDS: { value: Kind; label: string }[] = [
  { value: 'expense', label: 'Spending' },
  { value: 'income', label: 'Income' },
];

export default function InsightsScreen() {
  const today = useToday();
  const thisMonth = monthOf(today);
  const { transactions, settings } = useStore();
  const [kind, setKind] = useState<Kind>('expense');
  const [monthsBack, setMonthsBack] = useState(0);

  const entries = ofKind(transactions, kind);
  const month = addMonths(thisMonth, -monthsBack);
  // The chart moves one page at a time, so tapping a bar doesn't slide the others away.
  const page = Math.floor(monthsBack / MONTHS_SHOWN);
  const months = monthlyTotals(
    entries,
    addMonths(thisMonth, -page * MONTHS_SHOWN),
    MONTHS_SHOWN
  );

  const inThisMonth = inMonth(entries, month);
  const totals = totalsByCategory(inThisMonth);

  return (
    <TabScreen title="Insights">
      <Segments options={KINDS} value={kind} onChange={setKind} />
      <Card style={styles.card}>
        <View style={styles.monthLine}>
          <RoundButton
            label="Previous month"
            icon={{ ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' }}
            onPress={() => setMonthsBack(monthsBack + 1)}
          />
          <Txt variant="heading">{monthLabel(month, today)}</Txt>
          {monthsBack > 0 ? (
            <RoundButton
              label="Next month"
              icon={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
              onPress={() => setMonthsBack(monthsBack - 1)}
            />
          ) : (
            <View style={styles.placeholder} />
          )}
        </View>
        <View style={styles.total}>
          <HeroAmount value={formatMoney(sum(inThisMonth), settings.currency)} size={40} />
          <ChangeText entries={entries} month={month} today={today} />
        </View>
        <MonthChart
          months={months}
          selected={month}
          onSelect={(selected) => {
            const index = months.findIndex((m) => m.month === selected);
            setMonthsBack(page * MONTHS_SHOWN + (MONTHS_SHOWN - 1 - index));
          }}
        />
      </Card>

      <Card style={styles.card}>
        <Txt variant="heading">By category</Txt>
        {totals.length === 0 ? (
          <EmptyState
            title={kind === 'income' ? 'No income' : 'No expenses'}
            message={`Nothing was recorded in ${monthLabel(month, today)}.`}
          />
        ) : (
          <CategoryBars totals={totals} />
        )}
      </Card>
    </TabScreen>
  );
}

function ChangeText({
  entries,
  month,
  today,
}: {
  entries: Transaction[];
  month: string;
  today: string;
}) {
  const { settings } = useStore();
  const change = changeFromPreviousMonth(entries, month, today);
  if (!change) return null;

  const previous = monthName(addMonths(month, -1));
  const reference = change.partial ? `at this point in ${previous}` : `in ${previous}`;
  const amount = formatMoney(Math.abs(change.cents), settings.currency);
  return (
    <Txt variant="small" color="textSecondary">
      {change.cents === 0
        ? `Same as ${reference}`
        : `${amount} ${change.cents > 0 ? 'more' : 'less'} than ${reference}`}
    </Txt>
  );
}

const styles = StyleSheet.create({
  card: { gap: Space.lg },
  monthLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  placeholder: { width: 44, height: 44 },
  total: { alignItems: 'center' },
});
