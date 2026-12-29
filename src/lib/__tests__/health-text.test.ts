import { backupText, warningTexts } from '../health-text';
import { en } from '../languages/en';
import { hr } from '../languages/hr';

const at = (day: number, hour: number, minute: number) =>
  new Date(2026, 11, day, hour, minute).getTime();
const minutes = 60_000;
const health = { lastBackupAt: at(29, 3, 5), warnings: [], receivedAt: at(29, 15, 5) };

test('the last good backup has a British date and 24-hour time', () => {
  expect(backupText(health, 'synced', en)).toBe('Last good backup: 29 December, 03:05.');
  expect(backupText({ ...health, lastBackupAt: null }, 'synced', en)).toBe('No backup recorded yet.');
  expect(backupText(health, 'synced', hr)).toBe(
    'Zadnja uspješna sigurnosna kopija: 29. prosinca u 03:05.'
  );
});

test('says how old the information is when the laptop cannot be reached', () => {
  const fresh = 'Last good backup: 29 December, 03:05.';
  const old = `${fresh} As of 29 December, 15:05.`;
  jest.useFakeTimers({ now: health.receivedAt + 5 * minutes });
  // Also while it tries again, or the age would come and go.
  for (const status of ['away', 'error', 'syncing', 'starting'] as const) {
    expect(backupText(health, status, en)).toBe(old);
  }
  expect(backupText(health, 'synced', en)).toBe(fresh);
  // At home it syncs every 20 seconds, and the age must not flash up each time.
  jest.setSystemTime(health.receivedAt + 20_000);
  expect(backupText(health, 'syncing', en)).toBe(fresh);
  jest.useRealTimers();
});

test('every warning has a title and says what to do', () => {
  const texts = warningTexts(
    { ...health, warnings: ['backup_failed', 'backup_old', 'disk_low'] },
    en
  );
  expect(texts.map((t) => t.title)).toEqual([
    'The last backup failed',
    'No recent backup',
    'The laptop is running out of space',
  ]);
  for (const { advice } of texts) expect(advice).toMatch(/laptop/);
});

test('skips a warning that a newer server added', () => {
  expect(warningTexts({ ...health, warnings: ['too_hot', 'disk_low'] }, en)).toHaveLength(1);
  expect(warningTexts(null, en)).toEqual([]);
});
