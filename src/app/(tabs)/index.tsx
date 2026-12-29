import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BudgetMeter } from '@/components/budget-meter';
import { REPEAT_ICON, TransactionRow } from '@/components/transaction-row';
import { Card, EmptyState, HeroAmount, Icon, RoundButton, Txt } from '@/components/ui';
import { MaxWidth, Radius, Space } from '@/constants/theme';
import { useToday } from '@/hooks/use-today';
import { shortDayLabel, monthName, monthOf } from '@/lib/dates';
import { warningTexts } from '@/lib/health-text';
import { formatMoney, formatSigned } from '@/lib/money';
import { budgetStatus, inMonth, net, ofKind, sum } from '@/lib/summary';
import { syncText } from '@/lib/sync-text';
import { useStore } from '@/store/store';
import { useTheme } from '@/store/theme';

const RECENT_COUNT = 5;

export default function HomeScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const today = useToday();
  const { transactions, settings, health, sync } = useStore();
  const { currency, monthlyBudgetCents } = settings;

  const thisMonth = inMonth(transactions, monthOf(today));
  const spent = sum(ofKind(thisMonth, 'expense'));
  const income = sum(ofKind(thisMonth, 'income'));
  const left = net(thisMonth);
  const warnings = warningTexts(health);
  const budget =
    monthlyBudgetCents === null ? null : budgetStatus(spent, monthlyBudgetCents, today);

  return (
    <ScrollView style={{ backgroundColor: colors.background }}>
      <View
        style={[
          styles.hero,
          { paddingTop: insets.top + Space.xxl, backgroundImage: colors.hero },
        ]}>
        <Txt accessibilityRole="header">Spent in {monthName(today)}</Txt>
        <HeroAmount value={formatMoney(spent, currency)} />
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/budget')}
          style={({ pressed }) => [
            styles.pill,
            { backgroundColor: colors.heroControl },
            pressed && styles.pressed,
          ]}>
          <Txt variant="label">
            {!budget
              ? 'Set a monthly budget'
              : budget.leftCents >= 0
                ? `${formatMoney(budget.leftCents, currency)} left`
                : `${formatMoney(-budget.leftCents, currency)} over budget`}
          </Txt>
        </Pressable>

        <View style={styles.actions}>
          <RoundButton
            caption
            label="Add"
            icon={{ ios: 'plus', android: 'add', web: 'add' }}
            background="accent"
            color="onAccent"
            onPress={() => router.push('/transaction')}
          />
          <RoundButton
            caption
            label="Budget"
            icon={{ ios: 'target', android: 'target', web: 'target' }}
            background="heroControl"
            onPress={() => router.push('/budget')}
          />
          <RoundButton
            caption
            label="Recurring"
            icon={REPEAT_ICON}
            background="heroControl"
            onPress={() => router.push('/recurring')}
          />
        </View>
      </View>

      <View style={styles.content}>
        {sync.pending > 0 && sync.status !== 'syncing' && (
          <Txt variant="small" color="textSecondary" style={styles.waiting}>
            {syncText(sync)}
          </Txt>
        )}
        {warnings.length > 0 && (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.navigate('/settings')}
            style={({ pressed }) => pressed && styles.pressed}>
            <Card style={styles.warning}>
              <Icon
                name={{ ios: 'exclamationmark.triangle', android: 'warning', web: 'warning' }}
                color="danger"
              />
              <View style={styles.warningText}>
                {warnings.map(({ id, title }) => (
                  <Txt key={id} variant="heading">
                    {title}
                  </Txt>
                ))}
                <Txt variant="small" color="textSecondary">
                  Settings shows what to do.
                </Txt>
              </View>
            </Card>
          </Pressable>
        )}
        {transactions.length === 0 ? (
          <Card>
            <EmptyState
              title="Nothing here yet"
              message="Tap Add to record your first expense or income."
            />
          </Card>
        ) : (
          <Card style={styles.list}>
            {transactions.slice(0, RECENT_COUNT).map((transaction) => (
              <TransactionRow
                key={transaction.id}
                transaction={transaction}
                detail={shortDayLabel(transaction.date, today)}
              />
            ))}
            {transactions.length > RECENT_COUNT && (
              <Pressable
                accessibilityRole="button"
                onPress={() => router.navigate('/transactions')}
                style={({ pressed }) => [styles.seeAll, pressed && styles.pressed]}>
                <Txt variant="heading">See all</Txt>
              </Pressable>
            )}
          </Card>
        )}

        {income > 0 && (
          <Card style={styles.budget}>
            <Txt variant="heading">{monthName(today)} so far</Txt>
            <View style={styles.line}>
              <Txt color="textSecondary">Income</Txt>
              <Txt color="positive">{formatSigned(income, currency)}</Txt>
            </View>
            <View style={styles.line}>
              <Txt color="textSecondary">Spent</Txt>
              <Txt>{formatMoney(spent, currency)}</Txt>
            </View>
            <View style={styles.line}>
              <Txt>{left >= 0 ? 'Left over' : 'Spent more than came in'}</Txt>
              <Txt>{formatMoney(Math.abs(left), currency)}</Txt>
            </View>
          </Card>
        )}

        {budget && monthlyBudgetCents !== null && (
          <Card style={styles.budget}>
            <View style={styles.line}>
              <Txt variant="heading">Monthly budget</Txt>
              <Txt color="textSecondary">{Math.round(budget.used * 100)}% used</Txt>
            </View>
            <BudgetMeter status={budget} />
            <Txt variant="small" color={budget.level === 'over' ? 'danger' : 'textSecondary'}>
              {budget.level === 'over'
                ? `${formatMoney(spent, currency)} spent of ${formatMoney(monthlyBudgetCents, currency)}`
                : budget.daysLeft === 1
                  ? `${formatMoney(budget.leftCents, currency)} left for the last day of the month`
                  : `${formatMoney(budget.perDayCents, currency)} a day for the next ${budget.daysLeft} days`}
            </Txt>
          </Card>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  hero: {
    alignItems: 'center',
    gap: Space.sm,
    paddingHorizontal: Space.lg,
    paddingBottom: Space.xl,
  },
  pill: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: Space.lg,
    borderRadius: Radius.pill,
  },
  pressed: { opacity: 0.6 },
  actions: { flexDirection: 'row', gap: Space.lg, paddingTop: Space.xl },
  content: {
    width: '100%',
    maxWidth: MaxWidth,
    alignSelf: 'center',
    gap: Space.lg,
    paddingHorizontal: Space.lg,
    paddingBottom: Space.xl,
  },
  waiting: { textAlign: 'center' },
  warning: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  warningText: { flex: 1 },
  list: { padding: 0, paddingVertical: Space.sm },
  seeAll: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  budget: { gap: Space.md },
  line: { flexDirection: 'row', justifyContent: 'space-between' },
});
