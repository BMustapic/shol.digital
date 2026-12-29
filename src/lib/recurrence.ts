import { addDays, addMonths, dayOfMonth, daysInMonth, monthOf } from './dates';
import type { Language } from './languages';
import type { Frequency, Recurring, Transaction } from './types';

export const FREQUENCIES: Frequency[] = ['weekly', 'biweekly', 'monthly', 'yearly'];

/** More than 19 years of weekly entries. Only there to stop a runaway loop. */
const MAX_DATES = 1000;

/** Loses to every edit a person makes, whatever the order they reach the server in. */
const GENERATED_AT = 1;

type Schedule = Pick<Recurring, 'frequency' | 'startDate'>;

/** The date number `n`, counted from the start so the 31st comes back after a short month. */
function dateAt({ frequency, startDate }: Schedule, n: number): string {
  if (frequency === 'weekly') return addDays(startDate, 7 * n);
  if (frequency === 'biweekly') return addDays(startDate, 14 * n);
  const month = addMonths(monthOf(startDate), frequency === 'monthly' ? n : 12 * n);
  const day = Math.min(dayOfMonth(startDate), daysInMonth(month));
  return `${month}-${String(day).padStart(2, '0')}`;
}

/** Every date up to and including `last`. */
export function datesUpTo(schedule: Schedule, last: string): string[] {
  const dates: string[] = [];
  for (let n = 0; n < MAX_DATES; n++) {
    const date = dateAt(schedule, n);
    if (date > last) break;
    dates.push(date);
  }
  return dates;
}

/** The first date later than `day`. */
export function nextDateAfter(schedule: Schedule, day: string): string {
  return dateAt(schedule, datesUpTo(schedule, day).length);
}

/** "Every month on the 5th" */
export function describeSchedule(schedule: Schedule, language: Language): string {
  return language.schedules[schedule.frequency](schedule.startDate);
}

/**
 * Both phones may create the same entry while they can't see each other. Building the id from the
 * series and the date makes those two the same entry instead of a duplicate.
 */
export function occurrenceId(recurringId: string, date: string): string {
  return recurringId.slice(0, 28) + date.replaceAll('-', '');
}

export function createOccurrence(series: Recurring, date: string): Transaction {
  return {
    id: occurrenceId(series.id, date),
    kind: series.kind,
    amountCents: series.amountCents,
    category: series.category,
    note: series.note,
    date,
    recurringId: series.id,
    addedBy: series.addedBy,
    createdAt: series.createdAt,
    updatedAt: GENERATED_AT,
    deleted: false,
  };
}
