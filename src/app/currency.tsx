import { StyleSheet } from 'react-native';

import { closeModal, ModalScreen } from '@/components/screen';
import { Card, Row, Txt } from '@/components/ui';
import { Space } from '@/constants/theme';
import { showError } from '@/lib/confirm';
import { CURRENCIES } from '@/lib/money';
import { useStore } from '@/store/store';

export default function CurrencyScreen() {
  const { settings, updateSettings } = useStore();

  const choose = async (currency: string) => {
    try {
      await updateSettings({ currency });
      closeModal();
    } catch {
      showError('Could not change the currency', 'Please try again.');
    }
  };

  return (
    <ModalScreen title="Currency">
      <Txt variant="small" color="textSecondary">
        Amounts you already entered keep their numbers. They are not converted.
      </Txt>
      <Card style={styles.list}>
        {CURRENCIES.map(({ code, name }) => (
          <Row
            key={code}
            label={name}
            value={code}
            selected={settings.currency === code}
            onPress={() => choose(code)}
          />
        ))}
      </Card>
    </ModalScreen>
  );
}

const styles = StyleSheet.create({ list: { padding: 0, paddingVertical: Space.sm } });
