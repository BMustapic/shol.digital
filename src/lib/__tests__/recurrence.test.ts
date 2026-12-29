import { en } from '../languages/en';
import { datesUpTo, describeSchedule, nextDateAfter, occurrenceId } from '../recurrence';

test('monthly on the 31st uses the last day of short months and then returns to the 31st', () => {
  expect(datesUpTo({ frequency: 'monthly', startDate: '2027-12-31' }, '2028-04-30')).toEqual([
    '2027-12-31',
    '2028-01-31',
    '2028-02-29',
    '2028-03-31',
    '2028-04-30',
  ]);
});

test('weekly, every two weeks and yearly', () => {
  const dates = (frequency: 'weekly' | 'biweekly' | 'yearly', startDate: string, last: string) =>
    datesUpTo({ frequency, startDate }, last);
  expect(dates('weekly', '2026-12-25', '2027-01-08')).toEqual([
    '2026-12-25',
    '2027-01-01',
    '2027-01-08',
  ]);
  expect(dates('biweekly', '2026-03-20', '2026-04-05')).toEqual(['2026-03-20', '2026-04-03']);
  expect(dates('yearly', '2028-02-29', '2030-03-01')).toEqual([
    '2028-02-29',
    '2029-02-28',
    '2030-02-28',
  ]);
});

test('next date', () => {
  const monthly = { frequency: 'monthly', startDate: '2026-03-05' } as const;
  expect(nextDateAfter(monthly, '2026-03-04')).toBe('2026-03-05');
  expect(nextDateAfter(monthly, '2026-03-05')).toBe('2026-04-05');
  expect(datesUpTo(monthly, '2026-03-04')).toEqual([]);
});

test('ids are the same on every phone, different per date, and valid for the server', () => {
  const series = '3f2b8c1e-7d44-4a0b-9c55-0a1b2c3d4e5f';
  const id = occurrenceId(series, '2026-03-05');
  expect(id).toBe(occurrenceId(series, '2026-03-05'));
  expect(id).not.toBe(occurrenceId(series, '2026-04-05'));
  expect(id).toMatch(/^[0-9a-f-]{36}$/);
});

test('descriptions', () => {
  const describe = (frequency: 'weekly' | 'biweekly' | 'monthly' | 'yearly', startDate: string) =>
    describeSchedule({ frequency, startDate }, en);
  expect(describe('weekly', '2026-03-09')).toBe('Every Monday');
  expect(describe('biweekly', '2026-03-09')).toBe('Every second Monday');
  expect(describe('monthly', '2026-03-09')).toBe('Every month on the 9th');
  expect(describe('monthly', '2026-03-31')).toBe('Every month on the 31st or the last day');
  expect(describe('yearly', '2026-03-09')).toBe('Every year on 9 March');
  const days = ['01', '02', '03', '04', '11', '12', '13', '21', '22', '23'];
  expect(days.map((d) => describe('monthly', `2026-03-${d}`).split(' ').pop()).join(' ')).toBe(
    '1st 2nd 3rd 4th 11th 12th 13th 21st 22nd 23rd'
  );
});
