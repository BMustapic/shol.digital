import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { DateField } from '@/components/date-field';
import { EntryFields, NoteInput, useEntryFields, useSave } from '@/components/entry-fields';
import { ModalScreen } from '@/components/screen';
import { Button, Card, Chip, EmptyState, Txt } from '@/components/ui';
import { Space } from '@/constants/theme';
import { useToday } from '@/hooks/use-today';
import { confirmDelete } from '@/lib/confirm';
import { addDays, isDateBetween } from '@/lib/dates';
import { describeSchedule, FREQUENCIES, nextDateAfter } from '@/lib/recurrence';
import { useLanguage } from '@/store/language';
import { useStore } from '@/store/store';

/** Edits a series. Entries it already created stay as they are. */
export default function RecurringEditScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const today = useToday();
  const language = useLanguage();
  const text = language.series;
  const { recurring, updateRecurring, stopRecurring } = useStore();
  const { busy, save } = useSave();

  const [series] = useState(() => recurring.find((r) => r.id === id));
  const fields = useEntryFields(series);
  const [frequency, setFrequency] = useState(series?.frequency ?? 'monthly');
  const [initialNext] = useState(() => (series ? nextDateAfter(series, today) : today));
  const [next, setNext] = useState(initialNext);

  if (!series) {
    return (
      <ModalScreen title={language.recurring}>
        <EmptyState title={text.notFound} message={text.notFoundHelp} />
      </ModalScreen>
    );
  }

  const tomorrow = addDays(today, 1);
  const last = addDays(today, 3 * 366);
  const dateOk = isDateBetween(next, tomorrow, last);
  // Keeping the original start matters: "the 31st" would otherwise turn into the 28th in February.
  const rescheduled = next !== initialNext || frequency !== series.frequency;
  const startDate = rescheduled ? next : series.startDate;

  const onSave = () => {
    const { value } = fields;
    if (!value || !dateOk || busy) return;
    save(() => updateRecurring(series.id, { ...value, frequency, startDate }));
  };

  const onStop = () => {
    if (confirmDelete(text.stopQuestion, text.stopHelp)) save(() => stopRecurring(series.id));
  };

  return (
    <ModalScreen
      title={text.title[fields.kind]}
      footer={
        <View style={styles.footer}>
          <Button tone="danger" label={text.stop} disabled={busy} onPress={onStop} />
          <Button
            label={fields.missing ?? (dateOk ? language.entry.saveChanges : language.entry.chooseDate)}
            disabled={busy || !fields.value || !dateOk}
            onPress={onSave}
          />
        </View>
      }>
      <EntryFields fields={fields} />
      <Card style={styles.card}>
        <NoteInput fields={fields} />
        <View style={styles.chips}>
          {FREQUENCIES.map((value) => (
            <Chip
              key={value}
              label={language.frequencies[value]}
              selected={frequency === value}
              onPress={() => setFrequency(value)}
            />
          ))}
        </View>
        <View style={styles.chips}>
          <Txt>{text.nextOn}</Txt>
          <DateField value={next} min={tomorrow} max={last} onChange={setNext} />
        </View>
        {dateOk && (
          <Txt variant="small" color="textSecondary">
            {text.pastStay(describeSchedule({ frequency, startDate }, language))}
          </Txt>
        )}
      </Card>
    </ModalScreen>
  );
}

const styles = StyleSheet.create({
  footer: { gap: Space.xs },
  card: { gap: Space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Space.sm },
});
