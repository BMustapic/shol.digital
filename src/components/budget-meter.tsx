import { StyleSheet, View } from 'react-native';

import type { BudgetStatus } from '@/lib/summary';
import { useLanguage } from '@/store/language';
import { useTheme } from '@/store/theme';

export function BudgetMeter({ status }: { status: BudgetStatus }) {
  const { colors } = useTheme();
  const language = useLanguage();
  const fill = { ok: colors.accent, near: colors.warning, over: colors.dangerFill }[status.level];
  const percent = Math.round(status.used * 100);
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={language.home.budgetUsed}
      accessibilityValue={{
        min: 0,
        max: 100,
        now: Math.min(percent, 100),
        text: language.percent(percent),
      }}
      style={[styles.track, { backgroundColor: colors.accentSoft }]}>
      <View
        style={[styles.fill, { width: `${Math.min(percent, 100)}%`, backgroundColor: fill }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
});
