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
import { LANGUAGES } from '@/lib/languages';
import type { LanguagePreference, ThemePreference } from '@/lib/types';
import { useLanguage } from '@/store/language';
import { useStore } from '@/store/store';

const THEMES: ThemePreference[] = ['system', 'light', 'dark'];
const LANGUAGE_CHOICES = ['system', ...Object.keys(LANGUAGES)] as LanguagePreference[];

export default function SettingsScreen() {
  const today = useToday();
  const language = useLanguage();
  const text = language.settings;
  const { transactions, recurring, settings, setTheme, setLanguage, name, health, sync, syncNow } =
    useStore();
  const { currency, monthlyBudgetCents, theme } = settings;

  const onExport = async () => {
    if (transactions.length === 0) {
      showError(text.nothingToExport, text.nothingToExportHelp);
      return;
    }
    try {
      await exportCsv(toCsv(transactions, currency), `expenses-${today}.csv`);
    } catch {
      showError(text.exportFailed, text.exportFailedHelp);
    }
  };

  return (
    <TabScreen title={language.tabs.settings}>
      <Card style={styles.appearance}>
        <Txt variant="heading">{text.appearance}</Txt>
        <View style={styles.themes}>
          {THEMES.map((value) => (
            <Chip
              key={value}
              label={text.themes[value]}
              selected={theme === value}
              onPress={() => setTheme(value)}
            />
          ))}
        </View>
        <Txt variant="small" color="textSecondary">
          {text.themeHelp[theme]}
        </Txt>
      </Card>

      <Card style={styles.appearance}>
        <Txt variant="heading">{text.language}</Txt>
        <View style={styles.themes}>
          {LANGUAGE_CHOICES.map((value) => (
            <Chip
              key={value}
              label={value === 'system' ? text.deviceLanguage : LANGUAGES[value].name}
              selected={settings.language === value}
              onPress={() => setLanguage(value)}
            />
          ))}
        </View>
        <Txt variant="small" color="textSecondary">
          {text.languageHelp}
        </Txt>
      </Card>

      <Card style={styles.rows}>
        <Row
          icon={{ ios: 'target', android: 'target', web: 'target' }}
          label={language.budget.title}
          value={
            monthlyBudgetCents === null
              ? language.budget.notSet
              : formatMoney(monthlyBudgetCents, currency, language)
          }
          onPress={() => router.push('/budget')}
        />
        <Row
          icon={REPEAT_ICON}
          label={language.recurring}
          value={recurring.length === 0 ? text.noRecurring : String(recurring.length)}
          onPress={() => router.push('/recurring')}
        />
        <Row
          icon={{ ios: 'square.and.arrow.up', android: 'ios_share', web: 'ios_share' }}
          label={text.export}
          onPress={onExport}
        />
      </Card>

      <Card style={styles.sync}>
        <Txt variant="heading">{text.server}</Txt>
        <Txt variant="small" color="textSecondary">
          {syncText(sync, language)} {text.signedInAs(name ?? '')}
        </Txt>
        {health && (
          <Txt variant="small" color="textSecondary">
            {backupText(health, sync.status, language)}
          </Txt>
        )}
        {warningTexts(health, language).map(({ id, title, advice }) => (
          <View key={id}>
            <Txt color="danger">{title}</Txt>
            <Txt variant="small" color="textSecondary">
              {advice}
            </Txt>
          </View>
        ))}
        <View style={styles.themes}>
          <Chip label={text.syncNow} selected={false} onPress={syncNow} />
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
