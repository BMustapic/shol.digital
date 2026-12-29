import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { TabScreen } from '@/components/screen';
import { REPEAT_ICON } from '@/components/transaction-row';
import { Card, Chip, Row, Txt } from '@/components/ui';
import { Space } from '@/constants/theme';
import { useToday } from '@/hooks/use-today';
import { showError } from '@/lib/confirm';
import { toCsv } from '@/lib/csv';
import { exportCsv } from '@/lib/export-csv';
import { backupText, warningTexts } from '@/lib/health-text';
import { formatMoney } from '@/lib/money';
import { syncText } from '@/lib/sync-text';
import type { ThemePreference } from '@/lib/types';
import { useStore } from '@/store/store';

const THEMES: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'Device' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export default function SettingsScreen() {
  const today = useToday();
  const { transactions, recurring, settings, setTheme, name, health, sync, syncNow } =
    useStore();
  const { currency, monthlyBudgetCents, theme } = settings;

  const onExport = async () => {
    if (transactions.length === 0) {
      showError('Nothing to export', 'Add an expense or income first.');
      return;
    }
    try {
      await exportCsv(toCsv(transactions, currency), `expenses-${today}.csv`);
    } catch {
      showError('Export failed', 'The file could not be saved. Please try again.');
    }
  };

  return (
    <TabScreen title="Settings">
      <Card style={styles.appearance}>
        <Txt variant="heading">Appearance</Txt>
        <View style={styles.themes}>
          {THEMES.map(({ value, label }) => (
            <Chip
              key={value}
              label={label}
              selected={theme === value}
              onPress={() => setTheme(value)}
            />
          ))}
        </View>
        <Txt variant="small" color="textSecondary">
          {theme === 'system'
            ? 'Changes between light and dark with your device.'
            : `Always ${theme}, whatever your device uses.`}
        </Txt>
      </Card>

      <Card style={styles.rows}>
        <Row
          icon={{ ios: 'target', android: 'target', web: 'target' }}
          label="Monthly budget"
          value={monthlyBudgetCents === null ? 'Not set' : formatMoney(monthlyBudgetCents, currency)}
          onPress={() => router.push('/budget')}
        />
        <Row
          icon={REPEAT_ICON}
          label="Recurring"
          value={recurring.length === 0 ? 'None' : String(recurring.length)}
          onPress={() => router.push('/recurring')}
        />
        <Row
          icon={{ ios: 'square.and.arrow.up', android: 'ios_share', web: 'ios_share' }}
          label="Export as CSV"
          onPress={onExport}
        />
      </Card>

      <Card style={styles.sync}>
        <Txt variant="heading">Home server</Txt>
        <Txt variant="small" color="textSecondary">
          {syncText(sync)} You are signed in as {name}.
        </Txt>
        {health && (
          <Txt variant="small" color="textSecondary">
            {backupText(health, sync.status)}
          </Txt>
        )}
        {warningTexts(health).map(({ id, title, advice }) => (
          <View key={id}>
            <Txt color="danger">{title}</Txt>
            <Txt variant="small" color="textSecondary">
              {advice}
            </Txt>
          </View>
        ))}
        <View style={styles.themes}>
          <Chip label="Sync now" selected={false} onPress={syncNow} />
        </View>
      </Card>
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  appearance: { gap: Space.md },
  themes: { flexDirection: 'row', gap: Space.sm },
  rows: { padding: 0, paddingVertical: Space.sm },
  sync: { gap: Space.md },
});
