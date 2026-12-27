import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { DateField } from '@/components/date-field';
import { EntryFields, NoteInput, useEntryFields, useSave } from '@/components/entry-fields';
import { ModalScreen } from '@/components/screen';
import { Button, Card, Chip, EmptyState, RoundButton, Txt } from '@/components/ui';
import { Space } from '@/constants/theme';
import { useToday } from '@/hooks/use-today';
import { confirmDelete } from '@/lib/confirm';
import { addDays, addMonths, dayLabel, isDateBetween, monthOf } from '@/lib/dates';
import { datesUpTo, describeSchedule, FREQUENCIES, nextDateAfter } from '@/lib/recurrence';
import type { Frequency } from '@/lib/types';
import { useStore } from '@/store/store';

/** How far back a new series may start, as every date since then gets an entry. */
const MONTHS_BACK = 24;

/** Adds an entry (?repeat=1 starts as monthly), or edits the one given as ?id=… */
export default function TransactionScreen() {
  const { id, repeat } = useLocalSearchParams<{ id?: string; repeat?: string }>();
  const today = useToday();
  const { transactions, recurring, ...store } = useStore();
  const { busy, save } = useSave();

  // Read once: after deleting, the form must not change while the screen slides away.
  const [existing] = useState(() => transactions.find((t) => t.id === id));
  const fields = useEntryFields(existing);
  const [date, setDate] = useState(existing?.date ?? today);
  const [frequency, setFrequency] = useState<Frequency | null>(repeat ? 'monthly' : null);

  if (id && !existing) {
    return (
      <ModalScreen title="Edit entry">
        <EmptyState title="Entry not found" message="It may have been deleted." />
      </ModalScreen>
    );
  }

  const series = recurring.find((r) => r.id === existing?.recurringId);
  // A single entry records what happened; a series may also start later.
  const first = frequency ? `${addMonths(monthOf(today), -MONTHS_BACK)}-01` : '2000-01-01';
  const last = frequency ? addDays(today, 3 * 366) : today;
  const dateOk = isDateBetween(date, first, last);

  const chooseFrequency = (next: Frequency | null) => {
    setFrequency(next);
    if (next === null && date > today) setDate(today);
  };

  const onSave = () => {
    const { value } = fields;
    if (!value || !dateOk || busy) return;
    save(() => {
      if (frequency) {
        const input = { ...value, frequency, startDate: date };
        return existing ? store.makeRecurring(existing.id, input) : store.addRecurring(input);
      }
      const input = { ...value, date };
      return existing ? store.updateTransaction(existing.id, input) : store.addTransaction(input);
    });
  };

  const onDelete = () => {
    if (!existing) return;
    const message = series
      ? 'Only this one is deleted. The next ones will still be added.'
      : "This can't be undone.";
    if (confirmDelete('Delete this entry?', message)) {
      save(() => store.deleteTransaction(existing.id));
    }
  };

  const noun = fields.kind === 'income' ? 'income' : 'expense';
  const saveLabel =
    fields.missing ??
    (!dateOk ? 'Choose another date' : existing ? 'Save changes' : `Add ${noun}`);

  return (
    <ModalScreen
      title={existing ? `Edit ${noun}` : `New ${noun}`}
      action={
        existing && (
          <RoundButton
            label="Delete entry"
            icon={{ ios: 'trash', android: 'delete', web: 'delete' }}
            color="danger"
            onPress={onDelete}
          />
        )
      }
      footer={
        <Button label={saveLabel} disabled={busy || !fields.value || !dateOk} onPress={onSave} />
      }>
      <EntryFields fields={fields} autoFocus={!existing} />

      <Card style={styles.card}>
        <NoteInput fields={fields} />
        <View style={styles.chips}>
          <Chip label="Today" selected={date === today} onPress={() => setDate(today)} />
          <Chip
            label="Yesterday"
            selected={date === addDays(today, -1)}
            onPress={() => setDate(addDays(today, -1))}
          />
          <DateField value={date} min={first} max={last} onChange={setDate} />
        </View>
      </Card>

      {series ? (
        <Card style={styles.card}>
          <Txt variant="heading">{describeSchedule(series)}</Txt>
          <Txt variant="small" color="textSecondary">
            Changes on this screen affect only this entry.
          </Txt>
          <View style={styles.chips}>
            <Chip
              label="Edit all future ones"
              selected={false}
              onPress={() =>
                router.replace({ pathname: '/recurring-edit', params: { id: series.id } })
              }
            />
          </View>
        </Card>
      ) : (
        <Card style={styles.card}>
          <Txt variant="heading">Repeat</Txt>
          <View style={styles.chips}>
            <Chip label="Once" selected={!frequency} onPress={() => chooseFrequency(null)} />
            {FREQUENCIES.map(({ value, label }) => (
              <Chip
                key={value}
                label={label}
                selected={frequency === value}
                onPress={() => chooseFrequency(value)}
              />
            ))}
          </View>
          {frequency && dateOk && (
            <Txt variant="small" color="textSecondary">
              {repeatSummary({ frequency, startDate: date }, today)}
            </Txt>
          )}
        </Card>
      )}
    </ModalScreen>
  );
}

function repeatSummary(schedule: { frequency: Frequency; startDate: string }, today: string) {
  const due = datesUpTo(schedule, today).length;
  const next = dayLabel(nextDateAfter(schedule, today), today);
  const added = due === 0 ? '' : due === 1 ? ' Adds 1 entry now.' : ` Adds ${due} entries now.`;
  return `${describeSchedule(schedule)}.${added} ${due === 0 ? 'First' : 'Next'}: ${next}.`;
}

const styles = StyleSheet.create({
  card: { gap: Space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Space.sm },
});
