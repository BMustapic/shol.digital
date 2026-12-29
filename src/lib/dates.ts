// Dates are plain local calendar days ("2026-03-09") and months ("2026-03").
// They are never converted through UTC, so an expense can't jump to the day before or after.

import type { Language } from './languages';

const pad = (n: number) => String(n).padStart(2, '0');

export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Not in the device's language, which can be one with AM and PM. */
export function clockTime(date: Date, language: Language): string {
  return date.toLocaleTimeString(language.locale, { hour: '2-digit', minute: '2-digit' });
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

/** 0 for January. */
export function monthIndex(key: string): number {
  return Number(key.slice(5, 7)) - 1;
}

/** Date fields can hand over dates outside their limits, so check before saving. */
export function isDateBetween(dateKey: string, first: string, last: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(dateKey) && dateKey >= first && dateKey <= last;
}

/** "March", or "March 2025" when it isn't the current year. */
export function monthLabel(monthKey: string, today: string, language: Language): string {
  return addYear(language.monthName(monthKey), monthKey, today, language);
}

/** "Today", "Yesterday", "Tomorrow", "Monday, 9 March" or "9 March 2025". */
export function dayLabel(dateKey: string, today: string, language: Language): string {
  const dayMonth = language.dayMonth(dateKey);
  return (
    nearbyDay(dateKey, today, language) ??
    (sameYear(dateKey, today)
      ? `${language.weekday(dateKey)}, ${dayMonth}`
      : language.withYear(dayMonth, dateKey))
  );
}

/** Like dayLabel but short enough for a crowded line: "31 Dec" or "10 Jan 2027". */
export function shortDayLabel(dateKey: string, today: string, language: Language): string {
  return (
    nearbyDay(dateKey, today, language) ??
    addYear(language.shortDayMonth(dateKey), dateKey, today, language)
  );
}

function nearbyDay(dateKey: string, today: string, language: Language): string | null {
  if (dateKey === today) return language.today;
  if (dateKey === addDays(today, -1)) return language.yesterday;
  if (dateKey === addDays(today, 1)) return language.tomorrow;
  return null;
}

function sameYear(key: string, today: string): boolean {
  return key.slice(0, 4) === today.slice(0, 4);
}

function addYear(text: string, key: string, today: string, language: Language): string {
  return sameYear(key, today) ? text : language.withYear(text, key);
}
