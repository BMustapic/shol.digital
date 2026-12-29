import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BudgetMeter } from '@/components/budget-meter';
import { REPEAT_ICON, TransactionRow } from '@/components/transaction-row';
import { Card, EmptyState, HeroAmount, Icon, RoundButton, Txt } from '@/components/ui';
import { MaxWidth, Radius, Space } from '@/constants/theme';
import { useToday } from '@/hooks/use-today';
import { shortDayLabel, monthOf } from '@/lib/dates';
import { warningTexts } from '@/lib/health-text';
import { formatMoney, formatSigned } from '@/lib/money';
import { budgetStatus, inMonth, net, ofKind, sum } from '@/lib/summary';
import { syncText } from '@/lib/sync-text';
import { useLanguage } from '@/store/language';
import { useStore } from '@/store/store';
import { useTheme } from '@/store/theme';

const RECENT_COUNT = 5;

export default function HomeScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const today = useToday();
  const language = useLanguage();
  const text = language.home;
  const { transactions, settings, health, sync } = useStore();
  const { currency, monthlyBudgetCents } = settings;

  const money = (cents: number) => formatMoney(cents, currency, language);

  const thisMonth = inMonth(transactions, monthOf(today));
  const spent = sum(ofKind(thisMonth, 'expense'));
  const income = sum(ofKind(thisMonth, 'income'));
  const left = net(thisMonth);
  const warnings = warningTexts(health, language);
  const budget =
    monthlyBudgetCents === null ? null : budgetStatus(spent, monthlyBudgetCents, today);

  return (
    <ScrollView style={{ backgroundColor: colors.background }}>
      <View
        style={[
          styles.hero,
          { paddingTop: insets.top + Space.xxl, backgroundImage: colors.hero },
        ]}>
        <Txt accessibilityRole="header">{text.spentIn(today)}</Txt>
        <HeroAmount value={money(spent)} />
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
              ? text.setBudget
              : budget.leftCents >= 0
                ? text.left(money(budget.leftCents))
                : text.overBudget(money(-budget.leftCents))}
          </Txt>
        </Pressable>

        <View style={styles.actions}>
          <RoundButton
            caption
            label={text.add}
            icon={{ ios: 'plus', android: 'add', web: 'add' }}
            background="accent"
            color="onAccent"
            onPress={() => router.push('/transaction')}
          />
          <RoundButton
            caption
            label={text.budget}
            icon={{ ios: 'target', android: 'target', web: 'target' }}
            background="heroControl"
            onPress={() => router.push('/budget')}
          />
          <RoundButton
            caption
            label={language.recurring}
            icon={REPEAT_ICON}
            background="heroControl"
            onPress={() => router.push('/recurring')}
          />
        </View>
      </View>

      <View style={styles.content}>
        {sync.pending > 0 && sync.status !== 'syncing' && (
          <Txt variant="small" color="textSecondary" style={styles.waiting}>
            {syncText(sync, language)}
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
                  {text.settingsHelp}
                </Txt>
              </View>
            </Card>
          </Pressable>
        )}
        {transactions.length === 0 ? (
          <Card>
            <EmptyState title={language.nothingYet} message={text.empty} />
          </Card>
        ) : (
          <Card style={styles.list}>
            {transactions.slice(0, RECENT_COUNT).map((transaction) => (
              <TransactionRow
                key={transaction.id}
                transaction={transaction}
                detail={shortDayLabel(transaction.date, today, language)}
              />
            ))}
            {transactions.length > RECENT_COUNT && (
              <Pressable
                accessibilityRole="button"
                onPress={() => router.navigate('/transactions')}
                style={({ pressed }) => [styles.seeAll, pressed && styles.pressed]}>
                <Txt variant="heading">{text.seeAll}</Txt>
              </Pressable>
            )}
          </Card>
        )}

        {income > 0 && (
          <Card style={styles.budget}>
            <Txt variant="heading">{text.soFar(today)}</Txt>
            <View style={styles.line}>
              <Txt color="textSecondary">{text.income}</Txt>
              <Txt color="positive">{formatSigned(income, currency, language)}</Txt>
            </View>
            <View style={styles.line}>
              <Txt color="textSecondary">{text.spent}</Txt>
              <Txt>{money(spent)}</Txt>
            </View>
            <View style={styles.line}>
              <Txt>{left >= 0 ? text.leftOver : text.shortfall}</Txt>
              <Txt>{money(Math.abs(left))}</Txt>
            </View>
          </Card>
        )}

        {budget && monthlyBudgetCents !== null && (
          <Card style={styles.budget}>
            <View style={styles.line}>
              <Txt variant="heading">{language.budget.title}</Txt>
              <Txt color="textSecondary">{text.used(language.percent(Math.round(budget.used * 100)))}</Txt>
            </View>
            <BudgetMeter status={budget} />
            <Txt variant="small" color={budget.level === 'over' ? 'danger' : 'textSecondary'}>
              {budget.level === 'over'
                ? text.spentOf(money(spent), money(monthlyBudgetCents))
                : budget.daysLeft === 1
                  ? text.leftForLastDay(money(budget.leftCents))
                  : text.perDay(money(budget.perDayCents), budget.daysLeft)}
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
