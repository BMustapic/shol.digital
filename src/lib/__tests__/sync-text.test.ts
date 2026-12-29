import { en } from '../languages/en';
import { hr } from '../languages/hr';
import { syncText } from '../sync-text';

const syncedAt = (hour: number, minute: number) =>
  syncText(
    {
      status: 'synced',
      pending: 0,
      lastSyncedAt: new Date(2026, 2, 9, hour, minute).getTime(),
      error: null,
    },
    en
  );

test('the last sync time is in 24-hour format on an American device', () => {
  const original = Date.prototype.toLocaleTimeString;
  const spy = jest
    .spyOn(Date.prototype, 'toLocaleTimeString')
    .mockImplementation(function (this: Date, locale, options) {
      return original.call(this, locale ?? 'en-US', options);
    });
  expect(syncedAt(15, 5)).toBe('Synced at 15:05.');
  expect(syncedAt(0, 5)).toBe('Synced at 00:05.');
  spy.mockRestore();
});

test('a failed sync says why, and what is still waiting', () => {
  const failed = { status: 'error', pending: 2, lastSyncedAt: null, error: 'server_problem' } as const;
  expect(syncText(failed, en)).toBe(
    'Sync failed. The server had a problem. 2 changes saved on this phone.'
  );
  expect(syncText(failed, hr)).toBe(
    'Sinkronizacija nije uspjela. Došlo je do problema na poslužitelju. Na ovom mobitelu čeka: 2 promjene.'
  );
  expect(syncText({ ...failed, pending: 0, error: '' }, en)).toBe(
    'Sync failed. Something went wrong.'
  );
});
