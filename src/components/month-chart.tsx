import { Pressable, StyleSheet, View } from 'react-native';

import { Space } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { useLanguage } from '@/store/language';
import { useStore } from '@/store/store';
import { useTheme } from '@/store/theme';

import { Txt } from './ui';

const PLOT_HEIGHT = 132;

/** One bar per month. Tapping anywhere in a month's column selects it and shows its amount. */
export function MonthChart({
  months,
  selected,
  onSelect,
}: {
  months: { month: string; cents: number }[];
  selected: string;
  onSelect: (month: string) => void;
}) {
  const { colors } = useTheme();
  const language = useLanguage();
  const { currency } = useStore().settings;
  const largest = Math.max(1, ...months.map((m) => m.cents));

  return (
    <View style={styles.chart}>
      <View style={[styles.baseline, { backgroundColor: colors.border }]} />
      {months.map(({ month, cents }) => {
        const active = month === selected;
        return (
          <Pressable
            key={month}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`${language.monthName(month)}, ${formatMoney(cents, currency, language)}`}
            onPress={() => onSelect(month)}
            style={styles.column}>
            <View style={styles.plot}>
              <Txt
                variant="label"
                numberOfLines={1}
                adjustsFontSizeToFit
                color={active ? 'text' : 'textSecondary'}>
                {cents > 0 ? formatMoney(cents, currency, language, { whole: true }) : ''}
              </Txt>
              <View
                style={[
                  styles.bar,
                  {
                    height: cents > 0 ? Math.max(3, (cents / largest) * PLOT_HEIGHT) : 0,
                    backgroundColor: active ? colors.accent : colors.chartMuted,
                  },
                ]}
              />
            </View>
            <Txt variant="label" color={active ? 'text' : 'textSecondary'}>
              {language.monthShort(month)}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

const LABEL_SPACE = 22;

const styles = StyleSheet.create({
  chart: { flexDirection: 'row' },
  baseline: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: PLOT_HEIGHT + LABEL_SPACE,
    height: 1,
  },
  column: { flex: 1, alignItems: 'center', gap: Space.sm },
  plot: {
    height: PLOT_HEIGHT + LABEL_SPACE,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: Space.xs,
  },
  bar: { width: 24, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
});
