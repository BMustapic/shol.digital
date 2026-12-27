// Dates are plain local calendar days ("2026-03-09") and months ("2026-03").
// They are never converted through UTC, so an expense can't jump to the day before or after.

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]; // prettier-ignore
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const pad = (n: number) => String(n).padStart(2, '0');

export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Midday, so daylight-saving changes can't move the result to another day. */
export function fromDateKey(key: string): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

export function addDays(key: string, days: number): string {
  const date = fromDateKey(key);
  date.setDate(date.getDate() + days);
  return toDateKey(date);
}

export function monthOf(dateKey: string): string {
  return dateKey.slice(0, 7);
}

export function dayOfMonth(dateKey: string): number {
  return Number(dateKey.slice(8, 10));
}

export function addMonths(monthKey: string, months: number): string {
  const [year, month] = monthKey.split('-').map(Number);
  const date = new Date(year, month - 1 + months, 1, 12);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

export function daysInMonth(monthKey: string): number {
  const [year, month] = monthKey.split('-').map(Number);
  return new Date(year, month, 0, 12).getDate();
}

export function monthName(monthKey: string): string {
  return MONTHS[Number(monthKey.slice(5, 7)) - 1];
}

export function monthShort(monthKey: string): string {
  return monthName(monthKey).slice(0, 3);
}

/** "March", or "March 2025" when it isn't the current year. */
export function monthLabel(monthKey: string, today: string): string {
  const year = monthKey.slice(0, 4);
  return year === today.slice(0, 4) ? monthName(monthKey) : `${monthName(monthKey)} ${year}`;
}

/** "Today", "Yesterday", "Monday, 9 March" or "9 March 2025". */
export function dayLabel(dateKey: string, today: string): string {
  if (dateKey === today) return 'Today';
  if (dateKey === addDays(today, -1)) return 'Yesterday';
  const dayAndMonth = `${dayOfMonth(dateKey)} ${monthName(dateKey)}`;
  const year = dateKey.slice(0, 4);
  if (year !== today.slice(0, 4)) return `${dayAndMonth} ${year}`;
  return `${WEEKDAYS[fromDateKey(dateKey).getDay()]}, ${dayAndMonth}`;
}
