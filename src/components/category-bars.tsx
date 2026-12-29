import { StyleSheet, View } from 'react-native';

import { categoryName, getCategory } from '@/constants/categories';
import { Space } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import type { CategoryTotal } from '@/lib/summary';
import { useLanguage } from '@/store/language';
import { useStore } from '@/store/store';
import { useTheme } from '@/store/theme';

import { CategoryIcon, Txt } from './ui';

/** One bar per category, scaled to the largest. Every bar carries its name and amount. */
export function CategoryBars({ totals }: { totals: CategoryTotal[] }) {
  const { scheme } = useTheme();
  const language = useLanguage();
  const { currency } = useStore().settings;
  const largest = totals[0]?.cents ?? 0;

  return (
    <View style={styles.list}>
      {totals.map(({ category, cents, count, share }) => {
        const { color } = getCategory(category);
        const percent =
          share > 0 && share < 0.01 ? `<${language.percent(1)}` : language.percent(Math.round(share * 100));
        return (
          <View key={category} accessible style={styles.row}>
            <CategoryIcon category={category} />
            <View style={styles.content}>
              <View style={styles.line}>
                <Txt>{categoryName(category, language)}</Txt>
                <Txt>{formatMoney(cents, currency, language)}</Txt>
              </View>
              <View
                style={[
                  styles.bar,
                  { width: `${(cents / largest) * 100}%`, backgroundColor: color[scheme] },
                ]}
              />
              <View style={styles.line}>
                <Txt variant="label" color="textSecondary">
                  {language.entries(count)}
                </Txt>
                <Txt variant="label" color="textSecondary">
                  {percent}
                </Txt>
              </View>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: Space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  content: { flex: 1, gap: Space.xs },
  line: { flexDirection: 'row', justifyContent: 'space-between' },
  bar: { height: 6, minWidth: 4, borderTopRightRadius: 4, borderBottomRightRadius: 4 },
});
