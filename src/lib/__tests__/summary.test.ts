import { toCsv } from '../csv';
import { addDays, addMonths, dayLabel, daysInMonth, fromDateKey, numericDate, shortDayLabel, toDateKey } from '../dates';
import {
  budgetStatus,
  changeFromPreviousMonth,
  groupByDay,
  monthlyTotals,
  net,
  ofKind,
  searchTransactions,
  totalsByCategory,
} from '../summary';
import type { Transaction } from '../types';

let nextId = 1;
const expense = (date: string, amountCents: number, extra: Partial<Transaction> = {}): Transaction => ({
  id: String(nextId++),
  date,
  amountCents,
  category: 'groceries',
  note: '',
  kind: 'expense',
  recurringId: null,
  addedBy: 'Ana',
  createdAt: 0,
  updatedAt: 1,
  deleted: false,
  ...extra,
});

describe('dates', () => {
  test('month and year boundaries', () => {
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(addMonths('2025-11', 3)).toBe('2026-02');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(daysInMonth('2028-02')).toBe(29);
  });

  test('keys survive the trip through Date for every day of a year', () => {
    for (let i = 0, key = '2026-01-01'; i < 365; i++, key = addDays(key, 1)) {
      expect(toDateKey(fromDateKey(key))).toBe(key);
    }
  });

  test('labels', () => {
    expect(dayLabel('2026-03-09', '2026-03-09')).toBe('Today');
    expect(dayLabel('2026-02-28', '2026-03-01')).toBe('Yesterday');
    expect(dayLabel('2026-03-02', '2026-03-09')).toBe('Monday, 2 March');
    expect(dayLabel('2025-12-31', '2026-03-09')).toBe('31 December 2025');
    expect(numericDate('2026-03-09')).toBe('09. 03. 2026.');
    expect(shortDayLabel('2026-03-10', '2026-03-09')).toBe('Tomorrow');
    expect(shortDayLabel('2026-12-31', '2026-03-09')).toBe('31 Dec');
    expect(shortDayLabel('2027-01-10', '2026-12-27')).toBe('10 Jan 2027');
  });
});

test('totalsByCategory sorts by amount and shares add up to 1', () => {
  const totals = totalsByCategory([
    expense('2026-03-01', 1000),
    expense('2026-03-02', 7000, { category: 'travel' }),
    expense('2026-03-03', 2000),
  ]);
  expect(totals).toEqual([
    { category: 'travel', cents: 7000, count: 1, share: 0.7 },
    { category: 'groceries', cents: 3000, count: 2, share: 0.3 },
  ]);
});

test('groupByDay totals each day', () => {
  const groups = groupByDay([
    expense('2026-03-02', 100),
    expense('2026-03-02', 250),
    expense('2026-03-01', 400),
    expense('2026-03-01', 2000, { kind: 'income' }),
  ]);
  expect(groups.map((g) => [g.date, g.netCents, g.data.length])).toEqual([
    ['2026-03-02', -350, 2],
    ['2026-03-01', 1600, 2],
  ]);
});

test('monthlyTotals includes empty months and ignores others', () => {
  const list = [expense('2026-01-15', 500), expense('2025-11-01', 300), expense('2025-10-31', 9)];
  expect(monthlyTotals(list, '2026-01', 3)).toEqual([
    { month: '2025-11', cents: 300 },
    { month: '2025-12', cents: 0 },
    { month: '2026-01', cents: 500 },
  ]);
});

describe('changeFromPreviousMonth', () => {
  const list = [
    expense('2026-03-05', 1000),
    expense('2026-02-05', 400),
    expense('2026-02-20', 5000),
  ];
  test('a running month is compared with the same days', () => {
    expect(changeFromPreviousMonth(list, '2026-03', '2026-03-10')).toEqual({
      cents: 600,
      partial: true,
    });
  });
  test('a finished month is compared in full', () => {
    expect(changeFromPreviousMonth(list, '2026-03', '2026-04-02')).toEqual({
      cents: -4400,
      partial: false,
    });
  });
  test('the last day of a short month counts the whole longer month before it', () => {
    const feb = [expense('2026-02-28', 100), expense('2026-01-31', 900)];
    expect(changeFromPreviousMonth(feb, '2026-02', '2026-02-28')?.cents).toBe(-800);
  });
  test('nothing to compare with', () => {
    expect(changeFromPreviousMonth(list, '2026-02', '2026-03-10')).toBeNull();
  });
});

test('budgetStatus', () => {
  expect(budgetStatus(50000, 100000, '2026-03-22')).toEqual({
    leftCents: 50000,
    used: 0.5,
    level: 'ok',
    daysLeft: 10,
    perDayCents: 5000,
  });
  expect(budgetStatus(90000, 100000, '2026-03-31').level).toBe('near');
  expect(budgetStatus(100000, 100000, '2026-03-31').level).toBe('near');
  expect(budgetStatus(100001, 100000, '2026-03-31')).toMatchObject({
    level: 'over',
    leftCents: -1,
    perDayCents: 0,
  });
});

test('search matches notes and category names, and combines with a category filter', () => {
  const list = [
    expense('2026-03-02', 1, { note: 'Konzum' }),
    expense('2026-03-02', 2, { note: 'Tram', category: 'transport' }),
  ];
  expect(searchTransactions(list, ' KONZ ', null)).toHaveLength(1);
  expect(searchTransactions(list, 'transp', null)).toHaveLength(1);
  expect(searchTransactions(list, 'konz', 'transport')).toHaveLength(0);
  expect(searchTransactions(list, '', 'transport')).toHaveLength(1);
});

test('income is kept apart from spending', () => {
  const list = [
    expense('2026-03-02', 200000, { kind: 'income', category: 'salary' }),
    expense('2026-03-02', 5000),
  ];
  expect(net(list)).toBe(195000);
  expect(ofKind(list, 'expense')).toEqual([list[1]]);
  expect(searchTransactions(list, '', 'income')).toEqual([list[0]]);
  expect(searchTransactions(list, 'salar', null)).toEqual([list[0]]);
});

test('CSV escapes quotes and disarms spreadsheet formulas', () => {
  const csv = toCsv(
    [expense('2026-03-02', 1205, { note: 'Say "hi", ok' }), expense('2026-03-01', 5, { note: '=1+1', kind: 'income' })],
    'EUR'
  );
  expect(csv.split('\r\n')).toEqual([
    'Date,Type,Amount,Currency,Category,Note,Added by',
    '2026-03-02,Expense,12.05,EUR,Groceries,"Say ""hi"", ok",Ana',
    "2026-03-01,Income,0.05,EUR,Groceries,'=1+1,Ana",
    '',
  ]);
});
