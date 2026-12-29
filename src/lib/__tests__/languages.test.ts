import { readFileSync } from 'node:fs';

import { clockTime, dayLabel, monthLabel, shortDayLabel } from '../dates';
import { chooseLanguage, errorText } from '../languages';
import { en } from '../languages/en';
import { hr } from '../languages/hr';
import { amountToText, formatMoney, formatSigned, parseAmount } from '../money';
import { describeSchedule } from '../recurrence';
import type { Frequency } from '../types';

const NUMBERS = [1, 2, 5, 11, 21, 22];
/** Intl puts a space there that never breaks the line. */
const plain = (text: string) => text.replaceAll('\u00a0', ' ');

test('plural forms', () => {
  expect(NUMBERS.map(en.entries).join()).toBe(
    '1 entry,2 entries,5 entries,11 entries,21 entries,22 entries'
  );
  expect(NUMBERS.map(hr.entries).join()).toBe(
    '1 unos,2 unosa,5 unosa,11 unosa,21 unos,22 unosa'
  );
  expect(NUMBERS.map((n) => hr.sync.saved(n).split(': ')[1]).join(' ')).toBe(
    '1 promjena. 2 promjene. 5 promjena. 11 promjena. 21 promjena. 22 promjene.'
  );
  expect([2, 5, 21].map((n) => hr.home.perDay('5 €', n))).toEqual([
    '5 € na dan, još 2 dana',
    '5 € na dan, još 5 dana',
    '5 € na dan, još 21 dan',
  ]);
});

test('dates', () => {
  const today = '2026-03-09';
  const labels = (language: typeof en) => [
    dayLabel('2026-03-10', today, language),
    dayLabel('2026-03-02', today, language),
    dayLabel('2025-12-31', today, language),
    shortDayLabel('2026-12-31', today, language),
    shortDayLabel('2027-01-10', today, language),
    monthLabel('2026-03', today, language),
    monthLabel('2025-03', today, language),
    language.numericDate(today),
    language.home.spentIn(today),
  ];
  expect(dayLabel(today, today, en)).toBe('Today');
  expect(dayLabel('2026-02-28', '2026-03-01', en)).toBe('Yesterday');
  expect(dayLabel('2026-02-28', '2026-03-01', hr)).toBe('Jučer');
  expect(labels(en)).toEqual([
    'Tomorrow',
    'Monday, 2 March',
    '31 December 2025',
    '31 Dec',
    '10 Jan 2027',
    'March',
    'March 2025',
    '09/03/2026',
    'Spent in March',
  ]);
  expect(labels(hr)).toEqual([
    'Sutra',
    'Ponedjeljak, 2. ožujka',
    '31. prosinca 2025.',
    '31. pro',
    '10. sij 2027.',
    'Ožujak',
    'Ožujak 2025.',
    '09. 03. 2026.',
    'Potrošeno u ožujku',
  ]);
});

test('times are in 24-hour format', () => {
  const time = (hour: number) => new Date(2026, 2, 9, hour, 5);
  for (const language of [en, hr]) {
    expect([0, 9, 15].map((h) => clockTime(time(h), language))).toEqual(['00:05', '09:05', '15:05']);
  }
});

test('money, and an amount in the edit field', () => {
  expect(formatMoney(123450, 'EUR', en)).toBe('€1,234.50');
  expect(plain(formatMoney(123450, 'EUR', hr))).toBe('1.234,50 €');
  expect(plain(formatSigned(500, 'EUR', hr))).toBe('+5,00 €');
  expect(amountToText(1250, 2, en)).toBe('12.50');
  expect(amountToText(1250, 2, hr)).toBe('12,50');
  expect(parseAmount(amountToText(1250, 2, hr))).toBe(1250);
});

test('schedules in Croatian', () => {
  const describe = (frequency: Frequency, startDate: string) =>
    describeSchedule({ frequency, startDate }, hr);
  // From Monday to Sunday.
  const days = [9, 10, 11, 12, 13, 14, 15].map((d) => `2026-03-${String(d).padStart(2, '0')}`);
  expect(days.map((day) => describe('weekly', day))).toEqual([
    'Svaki ponedjeljak',
    'Svaki utorak',
    'Svaku srijedu',
    'Svaki četvrtak',
    'Svaki petak',
    'Svaku subotu',
    'Svaku nedjelju',
  ]);
  expect(describe('biweekly', '2026-03-11')).toBe('Svaku drugu srijedu');
  expect(describe('monthly', '2026-03-05')).toBe('Svakog 5. u mjesecu');
  expect(describe('monthly', '2026-03-31')).toBe('Svakog 31. u mjesecu ili zadnjeg dana');
  expect(describe('yearly', '2026-03-09')).toBe('Svake godine 9. ožujka');
});

test('sentences with another part in them', () => {
  expect(en.entry.repeatSummary('Every Monday', 0, 'Today')).toBe('Every Monday. First: Today.');
  expect(en.entry.repeatSummary('Every Monday', 1, 'Tomorrow')).toBe(
    'Every Monday. Adds 1 entry now. Next: Tomorrow.'
  );
  expect(hr.entry.repeatSummary('Svaki petak', 2, 'Sutra')).toBe(
    'Svaki petak. Odmah dodaje 2 unosa. Sljedeći put: sutra.'
  );
  expect(hr.entry.repeatSummary('Svaki petak', 0, '1. siječnja 2027.')).toBe(
    'Svaki petak. Prvi put: 1. siječnja 2027.'
  );
  const change = (language: typeof en, cents: number, partial: boolean) =>
    language.insights.change(cents, 'X', '2026-02', partial);
  expect(change(en, 5, true)).toBe('X more than at this point in February');
  expect(change(en, 0, false)).toBe('Same as in February');
  expect(change(hr, -5, true)).toBe('X manje nego do istog dana u veljači');
  expect(change(hr, 0, false)).toBe('Isto kao u veljači');
});

test('follows the device until a language is chosen', () => {
  expect(chooseLanguage('system', 'hr')).toBe(hr);
  expect(chooseLanguage('system', 'en')).toBe(en);
  expect(chooseLanguage('system', 'de')).toBe(en);
  expect(chooseLanguage('system', null)).toBe(en);
  expect(chooseLanguage('en', 'hr')).toBe(en);
  expect(chooseLanguage('hr', 'en')).toBe(hr);
});

test('every error code of the server has a text', () => {
  const server = readFileSync('server/server.py', 'utf8');
  const codes = [...server.matchAll(/raise ApiError\([^"\n]*"(\w+)"|"code": "(\w+)"/g)].map(
    (match) => match[1] ?? match[2]
  );
  expect(new Set(codes)).toEqual(new Set(Object.keys(en.serverErrors)));
  expect(errorText('wrong_code', hr)).toBe('Kod nije točan.');
  expect(errorText('from_a_newer_server', hr)).toBe(hr.unknownError);
});
